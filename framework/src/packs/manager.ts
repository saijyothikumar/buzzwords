import fs from "node:fs";
import path from "node:path";
import { compileGraph } from "../graph/compiler.js";
import { ENGINE_VERSION, GRAPH_SCHEMA_VERSION } from "../schemas/graph.js";
import { devLog } from "../telemetry/dev-log.js";
import {
  ActivePacksSchema,
  PACK_REPO_RE,
  PACK_SCHEMA_VERSION,
  PackBundleSchema,
  PackCatalogSchema,
  PackLockEntrySchema,
  PackManifestSchema,
  PacksLockFileSchema,
  SEMVER_RE,
  SHA40_RE,
  isSafeManifestRelPath,
  isValidPackId,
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

function assertValidPackId(packId: string): void {
  if (!isValidPackId(packId)) {
    devLog("error", "packs.manager", "validateId", `Rejected invalid or reserved pack id`, { code: "INVALID_PACK_ID", ctx: { packId } });
    throw new Error(`Invalid pack id "${packId}"`);
  }
}

function assertValidSemver(ver: string): void {
  if (!SEMVER_RE.test(ver)) {
    throw new Error(`Invalid pack version "${ver}"`);
  }
}

function compareSemver(a: string, b: string): number {
  const splitVer = (v: string) => {
    const clean = v.replace(/^v/, "");
    const dashIdx = clean.indexOf("-");
    const core = (dashIdx === -1 ? clean : clean.slice(0, dashIdx)).split(".").map((n) => Number.parseInt(n, 10) || 0);
    const pre = dashIdx === -1 ? [] : clean.slice(dashIdx + 1).split(".");
    return { core, pre };
  };
  const va = splitVer(a);
  const vb = splitVer(b);
  for (let i = 0; i < 3; i++) {
    const diff = (va.core[i] ?? 0) - (vb.core[i] ?? 0);
    if (diff !== 0) return diff;
  }
  if (va.pre.length === 0 && vb.pre.length === 0) return 0;
  if (va.pre.length === 0) return 1;
  if (vb.pre.length === 0) return -1;
  const maxLen = Math.max(va.pre.length, vb.pre.length);
  for (let i = 0; i < maxLen; i++) {
    const pa = va.pre[i];
    const pb = vb.pre[i];
    if (pa === undefined) return -1;
    if (pb === undefined) return 1;
    const na = /^\d+$/.test(pa);
    const nb = /^\d+$/.test(pb);
    if (na && nb) {
      const diff = Number(pa) - Number(pb);
      if (diff !== 0) return diff;
    } else if (na !== nb) {
      return na ? -1 : 1;
    } else if (pa !== pb) {
      return pa < pb ? -1 : 1;
    }
  }
  return 0;
}

function assertNotSymlinkIfPresent(p: string, label: string): boolean {
  try {
    const st = fs.lstatSync(p);
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing to traverse symlink for ${label}`);
    }
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw err;
  }
}

function resolveContainedPackDir(installedDir: string, packId: string, version?: string): string {
  assertValidPackId(packId);
  if (version !== undefined) assertValidSemver(version);
  const rootAbs = path.resolve(installedDir);
  assertNotSymlinkIfPresent(rootAbs, "packs installed directory");
  const pkgAbs = path.resolve(rootAbs, packId);
  const targetAbs = version !== undefined ? path.resolve(pkgAbs, version) : pkgAbs;
  const prefix = rootAbs.endsWith(path.sep) ? rootAbs : rootAbs + path.sep;
  if (!pkgAbs.startsWith(prefix) || !targetAbs.startsWith(prefix)) {
    throw new Error(`Pack path escaped installed directory for "${packId}"`);
  }
  assertNotSymlinkIfPresent(pkgAbs, `pack "${packId}"`);
  if (version !== undefined) {
    assertNotSymlinkIfPresent(targetAbs, `pack "${packId}@${version}"`);
  }
  return targetAbs;
}

function listFilesRecursive(dir: string, rootDir = dir, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const abs = path.join(dir, ent.name);
    if (ent.isSymbolicLink()) {
      out.push(path.relative(rootDir, abs).replace(/\\/g, "/"));
    } else if (ent.isDirectory()) {
      listFilesRecursive(abs, rootDir, out);
    } else if (ent.isFile()) {
      out.push(path.relative(rootDir, abs).replace(/\\/g, "/"));
    }
  }
  return out;
}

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
function writeRegistryAtomic(paths: PackStoragePaths, active: Record<string, string>, lock: PacksLockFile): void {
  const prevLockExists = fs.existsSync(paths.lockFile);
  const prevLockRaw = prevLockExists ? JSON.parse(fs.readFileSync(paths.lockFile, "utf8")) : null;
  atomicWriteJson(paths.lockFile, lock);
  try {
    atomicWriteJson(paths.activeFile, active);
  } catch (err) {
    try {
      if (prevLockRaw !== null) {
        atomicWriteJson(paths.lockFile, prevLockRaw);
      } else if (fs.existsSync(paths.lockFile)) {
        fs.unlinkSync(paths.lockFile);
      }
    } catch {
      // Best-effort rollback
    }
    throw err;
  }
}

const REGISTRY_LOCK_STALE_MS = 60_000;

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

function tryRecoverStaleLock(lockFile: string): boolean {
  try {
    const stat = fs.lstatSync(lockFile);
    if (stat.isSymbolicLink()) return false;
    const ageMs = Date.now() - stat.mtimeMs;
    if (ageMs > REGISTRY_LOCK_STALE_MS) {
      fs.unlinkSync(lockFile);
      return true;
    }
    const raw = JSON.parse(fs.readFileSync(lockFile, "utf8")) as { pid?: unknown };
    if (typeof raw.pid === "number" && !isProcessAlive(raw.pid)) {
      fs.unlinkSync(lockFile);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function withRegistryLock<T>(packsRootDir: string, fn: () => T): T {
  fs.mkdirSync(packsRootDir, { recursive: true });
  const lockFile = path.join(packsRootDir, ".registry.lock");
  assertNotSymlinkIfPresent(lockFile, "pack registry lock");
  const payload = JSON.stringify({ pid: process.pid, createdAt: Date.now() });
  let acquired = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(lockFile, payload, { encoding: "utf8", flag: "wx" });
      acquired = true;
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      if (attempt === 0 && tryRecoverStaleLock(lockFile)) continue;
      throw new Error(`Pack registry is locked by another operation (${lockFile})`);
    }
  }
  if (!acquired) {
    throw new Error(`Pack registry is locked by another operation (${lockFile})`);
  }
  try {
    return fn();
  } finally {
    try {
      fs.unlinkSync(lockFile);
    } catch {
      // Best-effort unlock
    }
  }
}

export function resolveActivePackDirs(globalPacksRoot?: string, projectPacksRoot?: string): string[] {
  const byId = new Map<string, string>();
  const loadScope = (rootDir?: string) => {
    if (!rootDir || !fs.existsSync(rootDir)) return;
    const p = getPackPaths(rootDir);
    let active: Record<string, string>;
    try {
      active = readActivePacks(rootDir);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code;
      const isPerm = code === "EACCES" || code === "EPERM";
      devLog(
        "warn",
        "packs.manager",
        "resolveActive",
        isPerm ? "active.json unreadable due to permissions" : "Corrupt active.json skipped",
        { code: isPerm ? "ACTIVE_JSON_UNREADABLE" : "CORRUPT_ACTIVE_JSON" },
      );
      return;
    }
    for (const [packId, ver] of Object.entries(active).sort(([a], [b]) => a.localeCompare(b))) {
      try {
        const dir = resolveContainedPackDir(p.installedDir, packId, ver);
        const contentDir = path.join(dir, "content");
        if (fs.existsSync(contentDir) && !fs.lstatSync(contentDir).isSymbolicLink() && fs.statSync(contentDir).isDirectory()) {
          byId.set(packId, contentDir);
        }
      } catch {
        devLog("warn", "packs.manager", "resolveActive", `Skipping invalid active pack entry`, { code: "INVALID_ACTIVE_PACK", ctx: { packId, ver } });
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
  offline?: boolean;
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
    if (relPath.includes("\\") || relPath.includes("\0") || relPath.includes(":")) {
      throw new Error(`Local path rejected: ${relPath}`);
    }
    const rootReal = fs.realpathSync(path.resolve(opts.fromLocalDir));
    const abs = path.resolve(rootReal, ...relPath.split("/"));
    const prefix = rootReal.endsWith(path.sep) ? rootReal : rootReal + path.sep;
    if (!abs.startsWith(prefix)) throw new Error(`Local path traversal rejected: ${relPath}`);
    if (!assertNotSymlinkIfPresent(abs, relPath)) throw new Error(`Pack file not found: ${abs}`);
    const absReal = fs.realpathSync(abs);
    if (!absReal.startsWith(prefix)) throw new Error(`Local symlink escaped pack directory: ${relPath}`);
    const stat = fs.statSync(absReal);
    if (!stat.isFile()) throw new Error(`Pack resource is not a file: ${relPath}`);
    if (opts.maxBytes !== undefined && stat.size > opts.maxBytes) {
      throw new Error(`Local pack file exceeds max size (${stat.size} > ${opts.maxBytes} bytes): ${relPath}`);
    }
    return fs.readFileSync(absReal);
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
  assertValidPackId(opts.packId);
  if (opts.version !== undefined) assertValidSemver(opts.version);
  if (opts.offline && !opts.fromLocalDir) {
    devLog("warn", "packs.manager", "install", `Blocked remote pack install in offline mode`, { code: "OFFLINE_BLOCK", ctx: { packId: opts.packId } });
    throw new Error("Remote pack install is disabled in --offline mode (provide --from <dir> for local install)");
  }
  const repo = opts.repo ?? DEFAULT_PACKS_REPO;
  if (!PACK_REPO_RE.test(repo)) {
    throw new Error(`Invalid pack repository identifier: "${repo}"`);
  }
  const catalog = await loadCatalog({
    repo,
    commitSha: opts.commitSha,
    fromLocalDir: opts.fromLocalDir,
    extraAllowedHosts: opts.extraAllowedHosts,
    fetchImpl: opts.fetchImpl,
    authToken: opts.authToken,
  });
  if (!opts.fromLocalDir && catalog.repo !== repo) {
    throw new Error(`Catalog repo mismatch: requested "${repo}", got "${catalog.repo}"`);
  }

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
  interface StagedPack {
    id: string;
    version: string;
    lockEntry: PackLockEntry;
    stageDir: string;
    stageIdx: string;
    finalDir: string;
    fileCount: number;
  }
  const staged: StagedPack[] = [];

  try {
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
      if (!isSafeManifestRelPath(manifestRel)) {
        throw new Error(`Unsafe manifestPath in catalog for "${id}": "${manifestRel}"`);
      }
      const manifestBuf = await readResourceBytes(manifestRel, {
        fromLocalDir: opts.fromLocalDir,
        repo,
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
      if (compareSemver(ENGINE_VERSION, manifest.minEngineVersion) < 0) {
        throw new Error(
          `Pack "${id}@${manifest.version}" requires engine >= ${manifest.minEngineVersion} (current: ${ENGINE_VERSION})`,
        );
      }
      if (manifest.id !== id) {
        throw new Error(`Pack manifest id mismatch: expected "${id}", got "${manifest.id}"`);
      }
      if (manifest.version !== targetVer) {
        throw new Error(`Pack manifest version mismatch for "${id}": expected "${targetVer}", got "${manifest.version}"`);
      }

      const packRelDir = path.posix.dirname(manifestRel);
      const bundleRel = `${packRelDir}/${manifest.bundleFile}`;
      const bundleBuf = await readResourceBytes(bundleRel, {
        fromLocalDir: opts.fromLocalDir,
        repo,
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
      const fileHashes: Record<string, string> = {};
      for (const f of bundle.files) {
        verifySha256(f.content, f.sha256, `${id}:${f.relPath}`);
        resolveSafePackPath(paths.stagingDir, f.relPath);
        fileHashes[f.relPath] = f.sha256.toLowerCase();
      }

      const lockEntry: PackLockEntry = {
        id,
        version: manifest.version,
        repo: catalog.repo,
        commitSha: effectiveSha,
        manifestSha256,
        bundleSha256: manifest.bundleSha256,
        license: manifest.license,
        installedAt: new Date().toISOString(),
        fileHashes,
      };

      if (opts.dryRun) {
        installed.push(lockEntry);
        continue;
      }

      // Stage -> content/ + meta/ -> compile-validate content/ only
      const stamp = `${process.pid}-${Date.now()}-${staged.length}`;
      const stageDir = path.join(paths.stagingDir, `${id}-${stamp}`);
      const stageContentDir = path.join(stageDir, "content");
      const stageMetaDir = path.join(stageDir, "meta");
      const stageIdx = path.join(paths.stagingDir, `${id}-idx-${stamp}`);
      const finalDir = resolveContainedPackDir(paths.installedDir, id, manifest.version);
      const item: StagedPack = {
        id,
        version: manifest.version,
        lockEntry,
        stageDir,
        stageIdx,
        finalDir,
        fileCount: bundle.files.length,
      };
      staged.push(item);

      fs.mkdirSync(stageContentDir, { recursive: true });
      fs.mkdirSync(stageMetaDir, { recursive: true });
      for (const f of bundle.files) {
        const dst = resolveSafePackPath(stageContentDir, f.relPath);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.writeFileSync(dst, f.content, "utf8");
      }
      fs.writeFileSync(path.join(stageMetaDir, "pack.manifest.json"), manifestBuf);
      fs.writeFileSync(path.join(stageMetaDir, "version.lock.json"), JSON.stringify(lockEntry, null, 2) + "\n", "utf8");

      const check = compileGraph({ sourcesDir: stageContentDir, indexDir: stageIdx, write: false });
      const errors = check.graph.diagnostics.filter((d) => d.severity === "error");
      if (errors.length > 0) {
        throw new Error(`Pack "${id}@${manifest.version}" failed compile validation: ${errors[0]!.message}`);
      }
    }

    if (!opts.dryRun && staged.length > 0) {
      withRegistryLock(opts.packsRootDir, () => {
        const active = readActivePacks(opts.packsRootDir);
        const lock = readPacksLock(opts.packsRootDir);
        const swapped: Array<{ finalDir: string; backupDir: string; movedOld: boolean }> = [];
        try {
          for (let i = 0; i < staged.length; i++) {
            const item = staged[i]!;
            fs.mkdirSync(path.dirname(item.finalDir), { recursive: true });
            const backupDir = path.join(paths.stagingDir, `${item.id}-bak-${process.pid}-${Date.now()}-${i}`);
            let movedOld = false;
            if (fs.existsSync(item.finalDir)) {
              fs.renameSync(item.finalDir, backupDir);
              movedOld = true;
            }
            swapped.push({ finalDir: item.finalDir, backupDir, movedOld });
            fs.renameSync(item.stageDir, item.finalDir);

            const prev = active[item.id];
            if (prev && prev !== item.version) {
              item.lockEntry.previousVersion = prev;
            } else if (lock.packs[item.id]?.previousVersion && lock.packs[item.id]!.previousVersion !== item.version) {
              item.lockEntry.previousVersion = lock.packs[item.id]!.previousVersion;
            }
            active[item.id] = item.version;
            lock.packs[item.id] = item.lockEntry;
          }
          writeRegistryAtomic(paths, active, lock);
        } catch (err) {
          for (let i = swapped.length - 1; i >= 0; i--) {
            const s = swapped[i]!;
            if (fs.existsSync(s.finalDir)) fs.rmSync(s.finalDir, { recursive: true, force: true });
            if (s.movedOld && fs.existsSync(s.backupDir)) fs.renameSync(s.backupDir, s.finalDir);
          }
          throw err;
        } finally {
          for (const s of swapped) {
            if (s.movedOld && fs.existsSync(s.backupDir)) fs.rmSync(s.backupDir, { recursive: true, force: true });
          }
        }
        for (const item of staged) {
          devLog("info", "packs.manager", "install", `Installed pack`, { ctx: { id: item.id, version: item.version, files: item.fileCount } });
          installed.push(item.lockEntry);
        }
      });
    }
  } finally {
    for (const item of staged) {
      if (fs.existsSync(item.stageDir)) fs.rmSync(item.stageDir, { recursive: true, force: true });
      if (fs.existsSync(item.stageIdx)) fs.rmSync(item.stageIdx, { recursive: true, force: true });
    }
  }

  return { installed, dryRun: Boolean(opts.dryRun) };
}

function verifyPackDirIntegrity(dir: string, locked: PackLockEntry): string | undefined {
  const manPath = path.join(dir, "meta", "pack.manifest.json");
  if (!assertNotSymlinkIfPresent(manPath, "meta/pack.manifest.json") || !fs.existsSync(manPath)) {
    return "missing meta/pack.manifest.json";
  }
  const manBuf = fs.readFileSync(manPath);
  if (sha256Hex(manBuf) !== locked.manifestSha256) {
    return "manifest SHA-256 mismatch";
  }
  PackManifestSchema.parse(JSON.parse(manBuf.toString("utf8")));

  const contentDir = path.join(dir, "content");
  if (!assertNotSymlinkIfPresent(contentDir, "content/") || !fs.existsSync(contentDir)) {
    return "missing or symlinked content/ directory";
  }

  const expectedHashes = locked.fileHashes;
  if (!expectedHashes || Object.keys(expectedHashes).length === 0) {
    return "missing per-file hashes in lock entry";
  }

  const actualFiles = listFilesRecursive(contentDir);
  const expectedSet = new Set(Object.keys(expectedHashes));
  const extras = actualFiles.filter((rel) => !expectedSet.has(rel));
  if (extras.length > 0) {
    return `unexpected extra file(s): ${extras.slice(0, 3).join(", ")}`;
  }

  for (const [rel, expectedHash] of Object.entries(expectedHashes)) {
    const abs = resolveSafePackPath(contentDir, rel);
    if (!assertNotSymlinkIfPresent(abs, rel) || !fs.existsSync(abs)) {
      return `missing or symlinked content file: ${rel}`;
    }
    const actualHash = sha256Hex(fs.readFileSync(abs));
    if (actualHash.toLowerCase() !== expectedHash.toLowerCase()) {
      return `content SHA-256 mismatch: ${rel}`;
    }
  }
  return undefined;
}

export function rollbackPack(packsRootDir: string, packId: string): { id: string; restoredVersion: string } {
  assertValidPackId(packId);
  return withRegistryLock(packsRootDir, () => {
    const paths = getPackPaths(packsRootDir);
    const lock = readPacksLock(packsRootDir);
    const active = readActivePacks(packsRootDir);
    const entry = lock.packs[packId];
    if (!entry?.previousVersion) {
      throw new Error(`No previous version recorded for pack "${packId}"`);
    }
    const prevVersion = entry.previousVersion;
    const prevDir = resolveContainedPackDir(paths.installedDir, packId, prevVersion);
    if (!fs.existsSync(prevDir)) {
      throw new Error(`Previous version directory missing for "${packId}@${prevVersion}"`);
    }
    const prevSnapshotPath = path.join(prevDir, "meta", "version.lock.json");
    if (!assertNotSymlinkIfPresent(prevSnapshotPath, "meta/version.lock.json") || !fs.existsSync(prevSnapshotPath)) {
      throw new Error(`Missing metadata snapshot (meta/version.lock.json) for "${packId}@${prevVersion}"`);
    }
    const parsed = PackLockEntrySchema.parse(JSON.parse(fs.readFileSync(prevSnapshotPath, "utf8")));
    if (parsed.id !== packId || parsed.version !== prevVersion) {
      throw new Error(`Metadata snapshot mismatch for "${packId}@${prevVersion}"`);
    }
    const verifyErr = verifyPackDirIntegrity(prevDir, parsed);
    if (verifyErr) {
      throw new Error(`Cannot rollback "${packId}" to "${prevVersion}": ${verifyErr}`);
    }
    const current = active[packId];
    active[packId] = prevVersion;
    lock.packs[packId] = { ...parsed, version: prevVersion, previousVersion: current };
    writeRegistryAtomic(paths, active, lock);
    devLog("info", "packs.manager", "rollback", `Rolled back pack`, { ctx: { packId, from: current, to: prevVersion } });
    return { id: packId, restoredVersion: prevVersion };
  });
}

export function removePack(packsRootDir: string, packId: string): { id: string; removed: boolean } {
  assertValidPackId(packId);
  return withRegistryLock(packsRootDir, () => {
    const paths = getPackPaths(packsRootDir);
    const pkgRoot = resolveContainedPackDir(paths.installedDir, packId);
    const active = readActivePacks(packsRootDir);
    const lock = readPacksLock(packsRootDir);
    const had = Boolean(active[packId] || lock.packs[packId] || fs.existsSync(pkgRoot));
    if (!had) return { id: packId, removed: false };
    delete active[packId];
    delete lock.packs[packId];
    writeRegistryAtomic(paths, active, lock);
    if (fs.existsSync(pkgRoot)) {
      fs.rmSync(pkgRoot, { recursive: true, force: true });
    }
    devLog("info", "packs.manager", "remove", `Removed pack`, { ctx: { packId, removed: had } });
    return { id: packId, removed: had };
  });
}

export function verifyInstalledPacks(packsRootDir: string): Array<{ id: string; version: string; ok: boolean; error?: string }> {
  const paths = getPackPaths(packsRootDir);
  const active = readActivePacks(packsRootDir);
  const lock = readPacksLock(packsRootDir);
  const results: Array<{ id: string; version: string; ok: boolean; error?: string }> = [];

  for (const [id, ver] of Object.entries(active).sort(([a], [b]) => a.localeCompare(b))) {
    try {
      const dir = resolveContainedPackDir(paths.installedDir, id, ver);
      const locked = lock.packs[id];
      if (!locked) {
        results.push({ id, version: ver, ok: false, error: "missing lock entry" });
        continue;
      }
      if (locked.version !== ver) {
        results.push({ id, version: ver, ok: false, error: `lock version mismatch (${locked.version} !== ${ver})` });
        continue;
      }
      const err = verifyPackDirIntegrity(dir, locked);
      if (err) {
        results.push({ id, version: ver, ok: false, error: err });
        continue;
      }
      results.push({ id, version: ver, ok: true });
    } catch (err) {
      results.push({ id, version: ver, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return results;
}
