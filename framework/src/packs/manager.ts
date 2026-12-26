import fs from "node:fs";
import path from "node:path";
import { compileGraph } from "../graph/compiler.js";
import { GRAPH_SCHEMA_VERSION } from "../schemas/graph.js";
import {
  ActivePacksSchema,
  PACK_SCHEMA_VERSION,
  PackBundleSchema,
  PackCatalogSchema,
  PackManifestSchema,
  PacksLockFileSchema,
  SHA40_RE,
  type PackCatalog,
  type PackLockEntry,
  type PackManifest,
  type PacksLockFile,
} from "../schemas/pack.js";
import {
  fetchVerifiedBytes,
  resolveSafePackPath,
  sha256Hex,
  verifySha256,
} from "./security.js";

export const DEFAULT_PACKS_REPO = "SaiSurla/buzzwords-packs";

function atomicWriteJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, filePath);
}

function readJsonIfExists<T>(filePath: string, parse: (v: unknown) => T, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return parse(raw);
}

export function hfResolveUrl(repo: string, commitSha: string, relPath: string): string {
  const cleanRepo = repo.replace(/^\/+|\/+$/g, "");
  const cleanRel = relPath.replace(/^\/+/, "");
  return `https://huggingface.co/datasets/${cleanRepo}/resolve/${commitSha}/${cleanRel}`;
}

export interface PackStoragePaths {
  rootDir: string;
  installedDir: string;
  stagingDir: string;
  activeFile: string;
  lockFile: string;
}

export function getPackPaths(packsRootDir: string): PackStoragePaths {
  return {
    rootDir: packsRootDir,
    installedDir: path.join(packsRootDir, "installed"),
    stagingDir: path.join(packsRootDir, "staging"),
    activeFile: path.join(packsRootDir, "active.json"),
    lockFile: path.join(packsRootDir, "packs.lock.json"),
  };
}

export function readActivePacks(packsRootDir: string): Record<string, string> {
  const p = getPackPaths(packsRootDir);
  return readJsonIfExists(p.activeFile, (v) => ActivePacksSchema.parse(v), {});
}

export function readPacksLock(packsRootDir: string): PacksLockFile {
  const p = getPackPaths(packsRootDir);
  return readJsonIfExists(p.lockFile, (v) => PacksLockFileSchema.parse(v), {
    schemaVersion: PACK_SCHEMA_VERSION,
    packs: {},
  });
}

/**
 * Returns ordered list of verified active pack directories (global first, then project overrides).
 * Hooks read ONLY from local disk — never touch network.
 */
export function resolveActivePackDirs(globalPacksRoot?: string, projectPacksRoot?: string): string[] {
  const byId = new Map<string, string>();
  const loadScope = (rootDir?: string) => {
    if (!rootDir || !fs.existsSync(rootDir)) return;
    const p = getPackPaths(rootDir);
    let active: Record<string, string>;
    try {
      active = readActivePacks(rootDir);
    } catch {
      return;
    }
    for (const [packId, ver] of Object.entries(active).sort(([a], [b]) => a.localeCompare(b))) {
      const dir = path.join(p.installedDir, packId, ver);
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
        byId.set(packId, dir);
      }
    }
  };
  loadScope(globalPacksRoot);
  loadScope(projectPacksRoot);
  return [...byId.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, dir]) => dir);
}

export interface InstallPackOptions {
  packsRootDir: string;
  packId: string;
  version?: string;
  repo?: string;
  commitSha?: string;
  fromLocalDir?: string;
  extraAllowedHosts?: string[];
  fetchImpl?: typeof fetch;
  authToken?: string;
  dryRun?: boolean;
}

export interface InstallPackResult {
  installed: PackLockEntry[];
  dryRun: boolean;
}

async function readResourceBytes(
  relPath: string,
  opts: { fromLocalDir?: string; repo: string; commitSha?: string; maxBytes?: number; extraAllowedHosts?: string[]; fetchImpl?: typeof fetch; authToken?: string },
): Promise<Buffer> {
  if (opts.fromLocalDir) {
    const abs = path.resolve(opts.fromLocalDir, ...relPath.split("/"));
    const rootAbs = path.resolve(opts.fromLocalDir);
    const prefix = rootAbs.endsWith(path.sep) ? rootAbs : rootAbs + path.sep;
    if (!abs.startsWith(prefix)) throw new Error(`Local path traversal rejected: ${relPath}`);
    if (!fs.existsSync(abs)) throw new Error(`Pack file not found: ${abs}`);
    return fs.readFileSync(abs);
  }
  if (!opts.commitSha || !SHA40_RE.test(opts.commitSha)) {
    throw new Error("Remote pack install requires an immutable 40-char commit SHA (--sha or pinned catalog.json)");
  }
  const url = hfResolveUrl(opts.repo, opts.commitSha, relPath);
  return fetchVerifiedBytes(url, {
    maxBytes: opts.maxBytes,
    extraAllowedHosts: opts.extraAllowedHosts,
    fetchImpl: opts.fetchImpl,
    authToken: opts.authToken,
  });
}

export async function loadCatalog(opts: {
  repo?: string;
  commitSha?: string;
  fromLocalDir?: string;
  extraAllowedHosts?: string[];
  fetchImpl?: typeof fetch;
  authToken?: string;
}): Promise<PackCatalog> {
  const repo = opts.repo ?? DEFAULT_PACKS_REPO;
  const bytes = await readResourceBytes("catalog.json", { ...opts, repo, maxBytes: 1_000_000 });
  return PackCatalogSchema.parse(JSON.parse(bytes.toString("utf8")));
}

export async function installPack(opts: InstallPackOptions): Promise<InstallPackResult> {
  const repo = opts.repo ?? DEFAULT_PACKS_REPO;
  const catalog = await loadCatalog({
    repo,
    commitSha: opts.commitSha,
    fromLocalDir: opts.fromLocalDir,
    extraAllowedHosts: opts.extraAllowedHosts,
    fetchImpl: opts.fetchImpl,
    authToken: opts.authToken,
  });

  // Expand virtual meta-packs (`includes`) recursively with cycle detection
  const catalogById = new Map(catalog.packs.map((p) => [p.id, p]));
  const expanded: string[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const expand = (id: string) => {
    if (visited.has(id)) return;
    if (visiting.has(id)) throw new Error(`Cyclic pack include detected involving "${id}"`);
    const entry = catalogById.get(id);
    if (!entry) throw new Error(`Pack "${id}" not found in catalog "${catalog.repo}"`);
    visiting.add(id);
    for (const inc of entry.includes) expand(inc);
    visiting.delete(id);
    visited.add(id);
    if (entry.entryCount > 0 || entry.manifestPath) {
      expanded.push(id);
    }
  };
  expand(opts.packId);

  const paths = getPackPaths(opts.packsRootDir);
  const installed: PackLockEntry[] = [];

  for (const id of expanded) {
    const entry = catalogById.get(id)!;
    const targetVer = id === opts.packId && opts.version ? opts.version : entry.version;
    const effectiveSha = opts.commitSha ?? entry.commitSha ?? "0".repeat(40);
    if (!opts.fromLocalDir && !SHA40_RE.test(effectiveSha)) {
      throw new Error(`Pack "${id}" lacks a valid 40-char commit SHA`);
    }
    const manifestRel =
      id === opts.packId && opts.version && opts.version !== entry.version
        ? `packs/${id}/v${targetVer}/pack.manifest.json`
        : entry.manifestPath ?? `packs/${id}/v${targetVer}/pack.manifest.json`;
    const manifestBuf = await readResourceBytes(manifestRel, {
      fromLocalDir: opts.fromLocalDir,
      repo: catalog.repo,
      commitSha: opts.fromLocalDir ? undefined : effectiveSha,
      maxBytes: 512_000,
      extraAllowedHosts: opts.extraAllowedHosts,
      fetchImpl: opts.fetchImpl,
      authToken: opts.authToken,
    });
    const manifestSha256 = sha256Hex(manifestBuf);
    const manifest: PackManifest = PackManifestSchema.parse(JSON.parse(manifestBuf.toString("utf8")));

    if (manifest.engineSchemaVersion !== GRAPH_SCHEMA_VERSION) {
      throw new Error(
        `Pack "${id}@${manifest.version}" expects graphSchemaVersion ${manifest.engineSchemaVersion}, engine has ${GRAPH_SCHEMA_VERSION}`,
      );
    }
    if (manifest.id !== id) {
      throw new Error(`Pack manifest id mismatch: expected "${id}", got "${manifest.id}"`);
    }

    const packRelDir = path.posix.dirname(manifestRel);
    const bundleRel = `${packRelDir}/${manifest.bundleFile}`;
    const bundleBuf = await readResourceBytes(bundleRel, {
      fromLocalDir: opts.fromLocalDir,
      repo: catalog.repo,
      commitSha: opts.fromLocalDir ? undefined : effectiveSha,
      maxBytes: manifest.bundleBytes,
      extraAllowedHosts: opts.extraAllowedHosts,
      fetchImpl: opts.fetchImpl,
      authToken: opts.authToken,
    });
    if (bundleBuf.byteLength !== manifest.bundleBytes) {
      throw new Error(`Bundle byte size mismatch for "${id}": expected ${manifest.bundleBytes}, got ${bundleBuf.byteLength}`);
    }
    verifySha256(bundleBuf, manifest.bundleSha256, `${id}@${manifest.version} bundle.json`);

    const bundle = PackBundleSchema.parse(JSON.parse(bundleBuf.toString("utf8")));
    if (bundle.packId !== id || bundle.version !== manifest.version) {
      throw new Error(`Bundle header mismatch for "${id}@${manifest.version}"`);
    }

    // Verify per-file hashes and path safety before touching disk
    for (const f of bundle.files) {
      verifySha256(f.content, f.sha256, `${id}:${f.relPath}`);
      resolveSafePackPath(paths.stagingDir, f.relPath);
    }

    const lockEntry: PackLockEntry = {
      id,
      version: manifest.version,
      repo: catalog.repo,
      commitSha: opts.fromLocalDir ? effectiveSha : effectiveSha,
      manifestSha256,
      bundleSha256: manifest.bundleSha256,
      license: manifest.license,
      installedAt: new Date().toISOString(),
    };

    if (opts.dryRun) {
      installed.push(lockEntry);
      continue;
    }

    // Stage -> write -> compile-validate -> atomic swap
    const stageDir = path.join(paths.stagingDir, `${id}-${process.pid}-${Date.now()}`);
    const stageIdx = path.join(paths.stagingDir, `${id}-idx-${process.pid}-${Date.now()}`);
    try {
      fs.mkdirSync(stageDir, { recursive: true });
      for (const f of bundle.files) {
        const dst = resolveSafePackPath(stageDir, f.relPath);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.writeFileSync(dst, f.content, "utf8");
      }
      fs.writeFileSync(path.join(stageDir, "pack.manifest.json"), manifestBuf);

      const check = compileGraph({ sourcesDir: stageDir, indexDir: stageIdx, write: false });
      const errors = check.graph.diagnostics.filter((d) => d.severity === "error");
      if (errors.length > 0) {
        throw new Error(`Pack "${id}@${manifest.version}" failed compile validation: ${errors[0]!.message}`);
      }

      const finalDir = path.join(paths.installedDir, id, manifest.version);
      fs.mkdirSync(path.dirname(finalDir), { recursive: true });
      if (fs.existsSync(finalDir)) {
        fs.rmSync(finalDir, { recursive: true, force: true });
      }
      fs.renameSync(stageDir, finalDir);

      // Update active.json and packs.lock.json atomically
      const active = readActivePacks(opts.packsRootDir);
      const lock = readPacksLock(opts.packsRootDir);
      const prev = active[id];
      if (prev && prev !== manifest.version) {
        lockEntry.previousVersion = prev;
      }
      active[id] = manifest.version;
      lock.packs[id] = lockEntry;
      atomicWriteJson(paths.activeFile, active);
      atomicWriteJson(paths.lockFile, lock);
      installed.push(lockEntry);
    } finally {
      if (fs.existsSync(stageDir)) fs.rmSync(stageDir, { recursive: true, force: true });
      if (fs.existsSync(stageIdx)) fs.rmSync(stageIdx, { recursive: true, force: true });
    }
  }

  return { installed, dryRun: Boolean(opts.dryRun) };
}

export function rollbackPack(packsRootDir: string, packId: string): { id: string; restoredVersion: string } {
  const paths = getPackPaths(packsRootDir);
  const lock = readPacksLock(packsRootDir);
  const active = readActivePacks(packsRootDir);
  const entry = lock.packs[packId];
  if (!entry?.previousVersion) {
    throw new Error(`No previous version recorded for pack "${packId}"`);
  }
  const prevDir = path.join(paths.installedDir, packId, entry.previousVersion);
  if (!fs.existsSync(prevDir)) {
    throw new Error(`Previous version directory missing for "${packId}@${entry.previousVersion}"`);
  }
  const current = active[packId];
  active[packId] = entry.previousVersion;
  lock.packs[packId] = { ...entry, version: entry.previousVersion, previousVersion: current };
  atomicWriteJson(paths.activeFile, active);
  atomicWriteJson(paths.lockFile, lock);
  return { id: packId, restoredVersion: entry.previousVersion };
}

export function removePack(packsRootDir: string, packId: string): { id: string; removed: boolean } {
  const paths = getPackPaths(packsRootDir);
  const active = readActivePacks(packsRootDir);
  const lock = readPacksLock(packsRootDir);
  const had = Boolean(active[packId] || lock.packs[packId]);
  delete active[packId];
  delete lock.packs[packId];
  const pkgRoot = path.join(paths.installedDir, packId);
  if (fs.existsSync(pkgRoot)) fs.rmSync(pkgRoot, { recursive: true, force: true });
  atomicWriteJson(paths.activeFile, active);
  atomicWriteJson(paths.lockFile, lock);
  return { id: packId, removed: had };
}

export function verifyInstalledPacks(packsRootDir: string): Array<{ id: string; version: string; ok: boolean; error?: string }> {
  const paths = getPackPaths(packsRootDir);
  const active = readActivePacks(packsRootDir);
  const lock = readPacksLock(packsRootDir);
  const results: Array<{ id: string; version: string; ok: boolean; error?: string }> = [];

  for (const [id, ver] of Object.entries(active).sort(([a], [b]) => a.localeCompare(b))) {
    const dir = path.join(paths.installedDir, id, ver);
    const manPath = path.join(dir, "pack.manifest.json");
    const locked = lock.packs[id];
    if (!fs.existsSync(manPath)) {
      results.push({ id, version: ver, ok: false, error: "missing pack.manifest.json" });
      continue;
    }
    try {
      const manBuf = fs.readFileSync(manPath);
      if (locked && sha256Hex(manBuf) !== locked.manifestSha256) {
        results.push({ id, version: ver, ok: false, error: "manifest SHA-256 mismatch" });
        continue;
      }
      PackManifestSchema.parse(JSON.parse(manBuf.toString("utf8")));
      results.push({ id, version: ver, ok: true });
    } catch (err) {
      results.push({ id, version: ver, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return results;
}
