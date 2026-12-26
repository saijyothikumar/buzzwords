import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveProjectScope, withRuntimePaths } from "../../src/config/runtime-paths.js";
import { handleHookEvent } from "../../src/hooks/handlers.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";

function makeBaseConfig(tmp: string, sourcesDir: string): ResolvedBuzzwordsConfig {
  const parsed = BuzzwordsConfigSchema.parse({
    configVersion: 1,
    telemetry: { enabled: false },
    decision: { enabled: false },
  });
  return {
    ...parsed,
    configPath: path.join(tmp, "buzzwords.config.yaml"),
    baseDir: tmp,
    resolvedPaths: {
      sourcesDir,
      indexDir: path.join(tmp, "index"),
      stateDir: path.join(tmp, "state"),
      parkingDir: path.join(tmp, "state", "parking"),
      telemetryFile: path.join(tmp, "state", "telemetry.jsonl"),
    },
  };
}

function writeRule(dir: string, id: string, summary: string) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, `${id.toLowerCase()}.md`),
    [
      "---",
      `id: ${id}`,
      `name: rule-${id.toLowerCase()}`,
      "domain: backend",
      "type: entry",
      "kind: rule",
      "priority: always",
      "status: active",
      `summary: ${summary}`,
      "---",
      summary,
    ].join("\n"),
    "utf8",
  );
}

describe("v0.5 M1 freshness and scope reliability", () => {
  it("refreshes index on UserPromptSubmit after source edit, addition, deletion, and same-size edit", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-v5-fresh-"));
    try {
      const sourcesDir = path.join(tmp, "sources", "backend");
      writeRule(sourcesDir, "BE-01", "Prevent alpha1111 stale reads");
      const cfg = makeBaseConfig(tmp, path.join(tmp, "sources"));

      // Initial SessionStart compiles graph
      await handleHookEvent({ event: "SessionStart", sessionId: "s1", cwd: tmp, raw: {} }, cfg);

      const hit1 = await handleHookEvent(
        { event: "UserPromptSubmit", sessionId: "s1", cwd: tmp, prompt: "Check BE-01 alpha1111", raw: {} },
        cfg,
      );
      expect(hit1.additionalContext).toContain("alpha1111");

      // Same-size edit inside coarse timestamp window
      const filePath = path.join(sourcesDir, "be-01.md");
      const orig = fs.readFileSync(filePath, "utf8");
      const updated = orig.replaceAll("alpha1111", "bravo2222");
      expect(updated.length).toBe(orig.length);
      const stat = fs.statSync(filePath);
      fs.writeFileSync(filePath, updated, "utf8");
      fs.utimesSync(filePath, stat.atime, stat.mtime); // force identical mtime!

      const hit2 = await handleHookEvent(
        { event: "UserPromptSubmit", sessionId: "s1", cwd: tmp, prompt: "Check BE-01 bravo2222", raw: {} },
        cfg,
      );
      expect(hit2.additionalContext).toContain("bravo2222");

      // Addition
      writeRule(sourcesDir, "BE-02", "Enforce charlie3333 timeout limit");
      const hit3 = await handleHookEvent(
        { event: "UserPromptSubmit", sessionId: "s1", cwd: tmp, prompt: "Check BE-02 charlie3333", raw: {} },
        cfg,
      );
      expect(hit3.additionalContext).toContain("BE-02");

      // Deletion
      fs.unlinkSync(path.join(sourcesDir, "be-02.md"));
      const hit4 = await handleHookEvent(
        { event: "UserPromptSubmit", sessionId: "s1", cwd: tmp, prompt: "Check BE-02 charlie3333", raw: {} },
        cfg,
      );
      expect(hit4.additionalContext ?? "").not.toContain("BE-02");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("handles corrupt graph.json gracefully and rebuilds safely", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-v5-corrupt-"));
    try {
      const sourcesDir = path.join(tmp, "sources", "backend");
      writeRule(sourcesDir, "BE-01", "Check BE-01 valid rule");
      const cfg = makeBaseConfig(tmp, path.join(tmp, "sources"));
      fs.mkdirSync(cfg.resolvedPaths.indexDir, { recursive: true });
      fs.writeFileSync(path.join(cfg.resolvedPaths.indexDir, "graph.json"), "{corrupt-json!!!", "utf8");

      const out = await handleHookEvent(
        { event: "UserPromptSubmit", sessionId: "s1", cwd: tmp, prompt: "Check BE-01 valid rule", raw: {} },
        cfg,
      );
      expect(out.additionalContext).toContain("BE-01");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("walks up to nearest non-Git marker within boundary without escaping workspaceRoot", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-v5-marker-"));
    try {
      const ws = path.join(tmp, "workspace");
      const nestedProj = path.join(ws, "app");
      const subDir = path.join(nestedProj, "src", "components");
      fs.mkdirSync(path.join(nestedProj, ".buzzwords"), { recursive: true });
      fs.writeFileSync(path.join(nestedProj, ".buzzwords", "project.yaml"), "name: app\n", "utf8");
      fs.mkdirSync(subDir, { recursive: true });

      const scope = resolveProjectScope({ projectDir: subDir, relOverlayDir: ".buzzwords/sources" });
      expect(scope.mode).toBe("marker");
      expect(scope.root?.toLowerCase()).toBe(fs.realpathSync.native(nestedProj).toLowerCase());

      // Marker outside workspaceRoot must NOT escape
      const outside = path.join(tmp, "outside");
      const insideWs = path.join(outside, "ws", "sub");
      fs.mkdirSync(path.join(outside, ".buzzwords"), { recursive: true });
      fs.writeFileSync(path.join(outside, ".buzzwords", "project.yaml"), "name: outside\n", "utf8");
      fs.mkdirSync(insideWs, { recursive: true });
      const bounded = resolveProjectScope({
        projectDir: insideWs,
        workspaceRoot: path.join(outside, "ws"),
        relOverlayDir: ".buzzwords/sources",
      });
      expect(bounded.root?.toLowerCase()).not.toBe(fs.realpathSync.native(outside).toLowerCase());
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("isolates stateDir and indexDir per project even without host dataDir", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-v5-nodatadir-"));
    try {
      const projA = path.join(tmp, "proj-a");
      const projB = path.join(tmp, "proj-b");
      fs.mkdirSync(path.join(projA, ".git"), { recursive: true });
      fs.mkdirSync(path.join(projB, ".git"), { recursive: true });
      const base = makeBaseConfig(tmp, path.join(tmp, "sources"));
      const cfgA = withRuntimePaths(base, { projectDir: projA });
      const cfgB = withRuntimePaths(base, { projectDir: projB });
      expect(cfgA.resolvedPaths.stateDir).not.toBe(cfgB.resolvedPaths.stateDir);
      expect(cfgA.resolvedPaths.telemetryFile).not.toBe(cfgB.resolvedPaths.telemetryFile);
      expect(cfgA.resolvedPaths.indexDir).not.toBe(cfgB.resolvedPaths.indexDir);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
