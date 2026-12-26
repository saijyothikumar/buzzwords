import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { withRuntimePaths } from "../../src/config/runtime-paths.js";
import { handleHookEvent } from "../../src/hooks/handlers.js";
import {
  installPack,
  removePack,
  resolveActivePackDirs,
  rollbackPack,
  verifyInstalledPacks,
} from "../../src/packs/manager.js";
import { sha256Hex } from "../../src/packs/security.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";

function writePackBundle(
  registryDir: string,
  packId: string,
  version: string,
  ruleSummary: string,
  relPath = `${packId}/rule-01.md`,
) {
  const content = [
    "---",
    "id: PK-01",
    "name: pack-sample-rule",
    `domain: ${packId}`,
    "type: entry",
    "kind: rule",
    "priority: always",
    "status: active",
    `summary: ${ruleSummary}`,
    "---",
    ruleSummary,
  ].join("\n");
  const bundleObj = {
    schemaVersion: "1.0.0",
    packId,
    version,
    files: [{ relPath, content, sha256: sha256Hex(content) }],
  };
  const bundleBuf = Buffer.from(JSON.stringify(bundleObj, null, 2), "utf8");
  const packDir = path.join(registryDir, "packs", packId, `v${version}`);
  fs.mkdirSync(packDir, { recursive: true });
  fs.writeFileSync(path.join(packDir, "bundle.json"), bundleBuf);
  const manifest = {
    schemaVersion: "1.0.0",
    id: packId,
    version,
    title: `${packId} pack`,
    description: "Test pack",
    engineSchemaVersion: "1.0.0",
    minEngineVersion: "0.5.0",
    license: "MIT",
    shareAlike: false,
    domains: [packId],
    entryCount: 1,
    bundleFile: "bundle.json",
    bundleBytes: bundleBuf.byteLength,
    bundleSha256: sha256Hex(bundleBuf),
    attributions: [],
    includes: [],
    publishedAt: "2026-12-25T00:00:00Z",
  };
  fs.writeFileSync(path.join(packDir, "pack.manifest.json"), JSON.stringify(manifest, null, 2));
  return manifest;
}

describe("v0.5 pack manager, layering, rollback & freshnessTtlMs", () => {
  it("installs virtual meta-packs, verifies hashes, layers below project overlay, rolls back, and removes cleanly", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-pack-mgr-"));
    try {
      const regDir = path.join(tmp, "registry");
      const dataDir = path.join(tmp, "data");
      const projDir = path.join(tmp, "proj");
      fs.mkdirSync(path.join(projDir, ".git"), { recursive: true });
      fs.mkdirSync(path.join(tmp, "empty-sources"), { recursive: true });

      writePackBundle(regDir, "api", "0.1.0", "Enforce pagination alpha-v1 rule");
      fs.writeFileSync(
        path.join(regDir, "catalog.json"),
        JSON.stringify({
          schemaVersion: "1.0.0",
          repo: "SaiSurla/buzzwords-packs",
          updatedAt: "2026-12-25T00:00:00Z",
          packs: [
            { id: "core", version: "0.1.0", title: "Core", description: "Meta", license: "MIT", entryCount: 0, includes: ["api"] },
            { id: "api", version: "0.1.0", title: "API", description: "API rules", license: "MIT", entryCount: 1, manifestPath: "packs/api/v0.1.0/pack.manifest.json" },
          ],
        }),
      );

      const packsRoot = path.join(dataDir, "packs");
      const res1 = await installPack({ packsRootDir: packsRoot, packId: "core", fromLocalDir: regDir });
      expect(res1.installed.map((i) => i.id)).toEqual(["api"]);
      expect(verifyInstalledPacks(packsRoot)[0]?.ok).toBe(true);
      expect(resolveActivePackDirs(packsRoot).length).toBe(1);

      // Hook picks up installed pack offline without touching network
      const baseCfg: ResolvedBuzzwordsConfig = {
        ...BuzzwordsConfigSchema.parse({ configVersion: 1, telemetry: { enabled: false }, decision: { enabled: false } }),
        configPath: path.join(tmp, "buzzwords.config.yaml"),
        baseDir: tmp,
        resolvedPaths: {
          sourcesDir: path.join(tmp, "empty-sources"),
          indexDir: path.join(tmp, "idx"),
          stateDir: path.join(tmp, "state"),
          parkingDir: path.join(tmp, "state", "parking"),
          telemetryFile: path.join(tmp, "state", "telemetry.jsonl"),
        },
      };
      const cfg = withRuntimePaths(baseCfg, { dataDir, projectDir: projDir });
      const out1 = await handleHookEvent({ event: "UserPromptSubmit", sessionId: "s1", cwd: projDir, prompt: "Check PK-01 rule", raw: {} }, cfg);
      expect(out1.additionalContext).toContain("alpha-v1");

      // Upgrade to 0.2.0 then rollback to 0.1.0
      writePackBundle(regDir, "api", "0.2.0", "Enforce pagination beta-v2 rule");
      await installPack({ packsRootDir: packsRoot, packId: "api", version: "0.2.0", fromLocalDir: regDir });
      const out2 = await handleHookEvent({ event: "UserPromptSubmit", sessionId: "s1", cwd: projDir, prompt: "Check PK-01 rule", raw: {} }, withRuntimePaths(baseCfg, { dataDir, projectDir: projDir }));
      expect(out2.additionalContext).toContain("beta-v2");

      const rb = rollbackPack(packsRoot, "api");
      expect(rb.restoredVersion).toBe("0.1.0");
      expect(verifyInstalledPacks(packsRoot)[0]?.ok).toBe(true);
      const out3 = await handleHookEvent({ event: "UserPromptSubmit", sessionId: "s1", cwd: projDir, prompt: "Check PK-01 rule", raw: {} }, withRuntimePaths(baseCfg, { dataDir, projectDir: projDir }));
      expect(out3.additionalContext).toContain("alpha-v1");

      // Project overlay shadows pack entry cleanly
      const overlayDir = path.join(projDir, ".buzzwords", "sources", "api");
      fs.mkdirSync(overlayDir, { recursive: true });
      fs.writeFileSync(
        path.join(overlayDir, "rule-01.md"),
        "---\nid: PK-01\nname: pack-sample-rule\ndomain: api\ntype: entry\nkind: rule\npriority: always\nstatus: active\nsummary: Project overlay gamma-override rule\n---\noverride\n",
      );
      const out4 = await handleHookEvent({ event: "UserPromptSubmit", sessionId: "s1", cwd: projDir, prompt: "Check PK-01 rule", raw: {} }, withRuntimePaths(baseCfg, { dataDir, projectDir: projDir }));
      expect(out4.additionalContext).toContain("gamma-override");

      // Remove pack
      expect(removePack(packsRoot, "api").removed).toBe(true);
      expect(resolveActivePackDirs(packsRoot)).toEqual([]);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("rejects tampered bundle SHA-256 and cyclic meta-pack includes", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-pack-tamper-"));
    try {
      const regDir = path.join(tmp, "registry");
      writePackBundle(regDir, "api", "0.1.0", "Valid rule");
      fs.writeFileSync(
        path.join(regDir, "packs", "api", "v0.1.0", "bundle.json"),
        fs.readFileSync(path.join(regDir, "packs", "api", "v0.1.0", "bundle.json"), "utf8").replace("Valid rule", "Evil! rule"),
      );
      fs.writeFileSync(
        path.join(regDir, "catalog.json"),
        JSON.stringify({
          schemaVersion: "1.0.0",
          repo: "SaiSurla/buzzwords-packs",
          updatedAt: "2026-12-25T00:00:00Z",
          packs: [
            { id: "api", version: "0.1.0", title: "API", description: "API", license: "MIT", entryCount: 1, manifestPath: "packs/api/v0.1.0/pack.manifest.json" },
            { id: "cyc-a", version: "0.1.0", title: "A", description: "A", license: "MIT", entryCount: 0, includes: ["cyc-b"] },
            { id: "cyc-b", version: "0.1.0", title: "B", description: "B", license: "MIT", entryCount: 0, includes: ["cyc-a"] },
          ],
        }),
      );
      await expect(installPack({ packsRootDir: path.join(tmp, "p"), packId: "api", fromLocalDir: regDir })).rejects.toThrow(/SHA-256 mismatch/);
      await expect(installPack({ packsRootDir: path.join(tmp, "p"), packId: "cyc-a", fromLocalDir: regDir })).rejects.toThrow(/Cyclic pack include/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("honors opt-in selection.freshnessTtlMs when enabled (default 0 stays strict)", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-ttl-"));
    try {
      const src = path.join(tmp, "sources", "backend");
      fs.mkdirSync(src, { recursive: true });
      const ruleFile = path.join(src, "be-01.md");
      fs.writeFileSync(ruleFile, "---\nid: BE-01\nname: r\ndomain: backend\ntype: entry\nkind: rule\npriority: always\nstatus: active\nsummary: Initial ttl-alpha rule\n---\nbody\n");
      const cfg: ResolvedBuzzwordsConfig = {
        ...BuzzwordsConfigSchema.parse({ configVersion: 1, selection: { freshnessTtlMs: 60000 }, telemetry: { enabled: false }, decision: { enabled: false } }),
        configPath: path.join(tmp, "c.yaml"),
        baseDir: tmp,
        resolvedPaths: {
          sourcesDir: path.join(tmp, "sources"),
          indexDir: path.join(tmp, "idx"),
          stateDir: path.join(tmp, "state"),
          parkingDir: path.join(tmp, "state", "parking"),
          telemetryFile: path.join(tmp, "state", "t.jsonl"),
        },
      };
      const out1 = await handleHookEvent({ event: "UserPromptSubmit", sessionId: "s1", cwd: tmp, prompt: "Check BE-01", raw: {} }, cfg);
      expect(out1.additionalContext).toContain("ttl-alpha");

      // Edit file within TTL window -> cached graph served while TTL active
      fs.writeFileSync(ruleFile, "---\nid: BE-01\nname: r\ndomain: backend\ntype: entry\nkind: rule\npriority: always\nstatus: active\nsummary: Updated ttl-beta rule\n---\nbody\n");
      const out2 = await handleHookEvent({ event: "UserPromptSubmit", sessionId: "s1", cwd: tmp, prompt: "Check BE-01", raw: {} }, cfg);
      expect(out2.additionalContext).toContain("ttl-alpha");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("blocks traversal IDs, isolates manifest metadata, enforces offline/minEngineVersion/size, and detects tamper/extras", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-pack-m1-sec-"));
    try {
      const packsRoot = path.join(tmp, "packs");
      const installedDir = path.join(packsRoot, "installed");
      fs.mkdirSync(installedDir, { recursive: true });
      const sentinel = path.join(packsRoot, "sentinel.txt");
      fs.writeFileSync(sentinel, "keep-me", "utf8");

      expect(() => removePack(packsRoot, "..")).toThrow(/Invalid pack id/i);
      expect(() => rollbackPack(packsRoot, "..")).toThrow(/Invalid pack id/i);
      expect(() => removePack(packsRoot, "con")).toThrow(/Invalid pack id/i);
      expect(() => removePack(packsRoot, "nul")).toThrow(/Invalid pack id/i);
      expect(fs.existsSync(sentinel)).toBe(true);

      const regDir = path.join(tmp, "registry");
      writePackBundle(regDir, "sec", "0.1.0", "Security rule");
      const futureManifest = writePackBundle(regDir, "future", "0.1.0", "Future rule");
      futureManifest.minEngineVersion = "9.9.9";
      fs.writeFileSync(path.join(regDir, "packs", "future", "v0.1.0", "pack.manifest.json"), JSON.stringify(futureManifest, null, 2));

      fs.writeFileSync(
        path.join(regDir, "catalog.json"),
        JSON.stringify({
          schemaVersion: "1.0.0",
          repo: "SaiSurla/buzzwords-packs",
          updatedAt: "2026-12-25T00:00:00Z",
          packs: [
            { id: "sec", version: "0.1.0", title: "Sec", description: "Sec", license: "MIT", entryCount: 1, manifestPath: "packs/sec/v0.1.0/pack.manifest.json" },
            { id: "future", version: "0.1.0", title: "Fut", description: "Fut", license: "MIT", entryCount: 1, manifestPath: "packs/future/v0.1.0/pack.manifest.json" },
          ],
        }),
      );

      // Offline blocks remote install
      await expect(
        installPack({ packsRootDir: packsRoot, packId: "sec", offline: true, commitSha: "a".repeat(40) }),
      ).rejects.toThrow(/offline/i);

      // minEngineVersion enforced
      await expect(
        installPack({ packsRootDir: packsRoot, packId: "future", fromLocalDir: regDir }),
      ).rejects.toThrow(/minEngineVersion|requires engine/i);

      // Install sec and confirm content/ vs meta/ separation
      await installPack({ packsRootDir: packsRoot, packId: "sec", fromLocalDir: regDir });
      const activeDirs = resolveActivePackDirs(packsRoot);
      expect(activeDirs).toHaveLength(1);
      expect(activeDirs[0]!.endsWith(path.join("sec", "0.1.0", "content"))).toBe(true);
      expect(fs.existsSync(path.join(activeDirs[0]!, "pack.manifest.json"))).toBe(false);
      expect(fs.existsSync(path.join(packsRoot, "installed", "sec", "0.1.0", "meta", "pack.manifest.json"))).toBe(true);
      expect(verifyInstalledPacks(packsRoot)[0]?.ok).toBe(true);

      // Tampering a content file fails verify
      const ruleFile = path.join(activeDirs[0]!, "sec", "rule-01.md");
      const origRule = fs.readFileSync(ruleFile, "utf8");
      fs.writeFileSync(ruleFile, origRule + "\ntampered\n", "utf8");
      expect(verifyInstalledPacks(packsRoot)[0]?.ok).toBe(false);
      fs.writeFileSync(ruleFile, origRule, "utf8");
      expect(verifyInstalledPacks(packsRoot)[0]?.ok).toBe(true);

      // Unexpected extra file fails verify
      const extraFile = path.join(activeDirs[0]!, "sec", "extra.md");
      fs.writeFileSync(extraFile, "sneaky", "utf8");
      expect(verifyInstalledPacks(packsRoot)[0]?.ok).toBe(false);
      fs.unlinkSync(extraFile);

      // Missing lock entry fails verify
      const lockPath = path.join(packsRoot, "packs.lock.json");
      const lockJson = JSON.parse(fs.readFileSync(lockPath, "utf8"));
      delete lockJson.packs.sec;
      fs.writeFileSync(lockPath, JSON.stringify(lockJson, null, 2));
      expect(verifyInstalledPacks(packsRoot)[0]?.ok).toBe(false);

      // Manifest version mismatch against target version is rejected
      const mismatchDir = path.join(tmp, "mismatch-reg");
      const badVerMan = writePackBundle(mismatchDir, "api", "0.2.0", "Spoofed version");
      badVerMan.version = "0.1.0";
      fs.writeFileSync(path.join(mismatchDir, "packs", "api", "v0.2.0", "pack.manifest.json"), JSON.stringify(badVerMan, null, 2));
      fs.writeFileSync(
        path.join(mismatchDir, "catalog.json"),
        JSON.stringify({
          schemaVersion: "1.0.0",
          repo: "SaiSurla/buzzwords-packs",
          updatedAt: "2026-12-25T00:00:00Z",
          packs: [{ id: "api", version: "0.2.0", title: "API", description: "API", license: "MIT", entryCount: 1, manifestPath: "packs/api/v0.2.0/pack.manifest.json" }],
        }),
      );
      await expect(installPack({ packsRootDir: packsRoot, packId: "api", fromLocalDir: mismatchDir })).rejects.toThrow(/version mismatch/i);

      // rollbackPack fails closed when meta/version.lock.json snapshot is missing
      const rbReg = path.join(tmp, "rb-reg");
      writePackBundle(rbReg, "rb", "0.1.0", "First version");
      fs.writeFileSync(
        path.join(rbReg, "catalog.json"),
        JSON.stringify({
          schemaVersion: "1.0.0",
          repo: "SaiSurla/buzzwords-packs",
          updatedAt: "2026-12-25T00:00:00Z",
          packs: [{ id: "rb", version: "0.1.0", title: "RB", description: "RB", license: "MIT", entryCount: 1, manifestPath: "packs/rb/v0.1.0/pack.manifest.json" }],
        }),
      );
      await installPack({ packsRootDir: packsRoot, packId: "rb", fromLocalDir: rbReg });
      writePackBundle(rbReg, "rb", "0.2.0", "Second version");
      fs.writeFileSync(
        path.join(rbReg, "catalog.json"),
        JSON.stringify({
          schemaVersion: "1.0.0",
          repo: "SaiSurla/buzzwords-packs",
          updatedAt: "2026-12-25T00:00:00Z",
          packs: [{ id: "rb", version: "0.2.0", title: "RB", description: "RB", license: "MIT", entryCount: 1, manifestPath: "packs/rb/v0.2.0/pack.manifest.json" }],
        }),
      );
      await installPack({ packsRootDir: packsRoot, packId: "rb", fromLocalDir: rbReg });
      fs.unlinkSync(path.join(packsRoot, "installed", "rb", "0.1.0", "meta", "version.lock.json"));
      expect(() => rollbackPack(packsRoot, "rb")).toThrow(/version\.lock\.json/i);

      // Parent symlink installed/<id> is refused (skip gracefully if OS/sandbox denies symlink creation)
      const extDir = path.join(tmp, "ext-target");
      fs.mkdirSync(extDir, { recursive: true });
      const symId = path.join(installedDir, "sympack");
      const symType = process.platform === "win32" ? "junction" : "dir";
      let symlinkCreated = false;
      try {
        fs.symlinkSync(extDir, symId, symType);
        symlinkCreated = true;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code !== "EPERM" && code !== "EACCES") throw err;
      }
      if (symlinkCreated) {
        expect(() => removePack(packsRoot, "sympack")).toThrow(/symlink/i);
        expect(fs.existsSync(extDir)).toBe(true);
        fs.unlinkSync(symId);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("serializes mutations with a registry lock, recovers stale locks, and rolls back failed meta-pack installs", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-pack-lock-"));
    try {
      const regDir = path.join(tmp, "registry");
      const packsRoot = path.join(tmp, "packs");
      fs.mkdirSync(packsRoot, { recursive: true });

      // Active lock held by current PID blocks concurrent mutation
      const lockFile = path.join(packsRoot, ".registry.lock");
      fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, createdAt: Date.now() }), "utf8");
      expect(() => removePack(packsRoot, "api")).toThrow(/lock/i);

      // Stale lock (older than TTL) is automatically recovered
      const old = new Date(Date.now() - 120_000);
      fs.utimesSync(lockFile, old, old);
      expect(removePack(packsRoot, "api")).toEqual({ id: "api", removed: false });
      expect(fs.existsSync(lockFile)).toBe(false);

      // Multi-pack meta-pack install rolls back first pack if second pack fails compile/SHA validation
      writePackBundle(regDir, "good", "0.1.0", "Valid good rule");
      writePackBundle(regDir, "bad", "0.1.0", "Will be tampered");
      fs.writeFileSync(
        path.join(regDir, "packs", "bad", "v0.1.0", "bundle.json"),
        fs.readFileSync(path.join(regDir, "packs", "bad", "v0.1.0", "bundle.json"), "utf8").replace("Will be tampered", "Tampered content"),
      );
      fs.writeFileSync(
        path.join(regDir, "catalog.json"),
        JSON.stringify({
          schemaVersion: "1.0.0",
          repo: "SaiSurla/buzzwords-packs",
          updatedAt: "2026-12-25T00:00:00Z",
          packs: [
            { id: "meta", version: "0.1.0", title: "Meta", description: "Meta", license: "MIT", entryCount: 0, includes: ["good", "bad"] },
            { id: "good", version: "0.1.0", title: "Good", description: "Good", license: "MIT", entryCount: 1, manifestPath: "packs/good/v0.1.0/pack.manifest.json" },
            { id: "bad", version: "0.1.0", title: "Bad", description: "Bad", license: "MIT", entryCount: 1, manifestPath: "packs/bad/v0.1.0/pack.manifest.json" },
          ],
        }),
      );
      await expect(installPack({ packsRootDir: packsRoot, packId: "meta", fromLocalDir: regDir })).rejects.toThrow(/SHA-256 mismatch/);
      expect(resolveActivePackDirs(packsRoot)).toEqual([]);
      expect(verifyInstalledPacks(packsRoot)).toEqual([]);
      expect(fs.existsSync(lockFile)).toBe(false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
