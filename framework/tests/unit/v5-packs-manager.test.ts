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
});
