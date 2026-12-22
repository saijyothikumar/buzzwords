import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findProjectSources, withRuntimePaths } from "../../src/config/runtime-paths.js";
import { compileGraph, computeSourceHash } from "../../src/graph/compiler.js";
import { claimOncePerSession } from "../../src/hosts/run-hook.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bw-pkg-"));
  tempDirs.push(dir);
  return dir;
}

function baseConfig(root: string): ResolvedBuzzwordsConfig {
  const parsed = BuzzwordsConfigSchema.parse({ configVersion: 1 });
  return {
    ...parsed,
    configPath: path.join(root, "buzzwords.config.yaml"),
    baseDir: root,
    resolvedPaths: {
      sourcesDir: path.join(root, "sources"),
      indexDir: path.join(root, ".state/index"),
      stateDir: path.join(root, ".state"),
      parkingDir: path.join(root, ".state/parking"),
      telemetryFile: path.join(root, ".state/telemetry.jsonl"),
      activeChecklistFile: path.join(root, ".state/active-checklist.json"),
    },
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("packaging, overlay & runtime paths", () => {
  it("finds .buzzwords/sources from nested subfolder and stops at .git", () => {
    const tmp = makeTempDir();
    const proj = path.join(tmp, "repo");
    const nested = path.join(proj, "a/b");
    const overlay = path.join(proj, ".buzzwords/sources");
    fs.mkdirSync(path.join(proj, ".git"), { recursive: true });
    fs.mkdirSync(nested, { recursive: true });
    fs.mkdirSync(overlay, { recursive: true });
    expect(findProjectSources(nested, ".buzzwords/sources")).toBe(overlay);
    expect(findProjectSources(nested, "")).toBeUndefined();

    const outer = makeTempDir();
    const inner = path.join(outer, "inner");
    fs.mkdirSync(path.join(outer, ".buzzwords/sources"), { recursive: true });
    fs.mkdirSync(path.join(inner, ".git"), { recursive: true });
    expect(findProjectSources(inner, ".buzzwords/sources")).toBeUndefined();
  });

  it("isolates overlay index per project while sharing stateDir under dataDir", () => {
    const root = makeTempDir();
    const data = makeTempDir();
    const p1 = path.join(makeTempDir(), "p1");
    const p2 = path.join(makeTempDir(), "p2");
    fs.mkdirSync(path.join(p1, ".buzzwords/sources"), { recursive: true });
    fs.mkdirSync(path.join(p2, ".buzzwords/sources"), { recursive: true });

    const cfg = baseConfig(root);
    const plain = withRuntimePaths(cfg, { dataDir: data });
    expect(plain.resolvedPaths.indexDir.startsWith(data)).toBe(true);
    expect(plain.resolvedPaths.stateDir.startsWith(data)).toBe(true);
    expect(plain.resolvedPaths.sourcesDir).toBe(cfg.resolvedPaths.sourcesDir);

    const r1 = withRuntimePaths(cfg, { dataDir: data, projectDir: p1 });
    const r2 = withRuntimePaths(cfg, { dataDir: data, projectDir: p2 });
    expect(r1.resolvedPaths.indexDir).not.toBe(r2.resolvedPaths.indexDir);
    expect(r1.resolvedPaths.stateDir).toBe(r2.resolvedPaths.stateDir);
    expect(withRuntimePaths(cfg, {}).resolvedPaths.indexDir).toBe(cfg.resolvedPaths.indexDir);
  });

  it("layers project overlay over plugin sources with SHADOWED_BY_PROJECT diagnostics", () => {
    const tmp = makeTempDir();
    const pluginSrc = path.join(tmp, "plugin-src/backend");
    const projSrc = path.join(tmp, "proj-src/backend");
    fs.mkdirSync(pluginSrc, { recursive: true });
    fs.mkdirSync(projSrc, { recursive: true });

    const mk = (id: string, name: string, body: string) =>
      `---\nid: ${id}\nname: ${name}\ntype: entry\nkind: rule\npriority: situational\ndomain: backend\n---\n${body}\n`;

    const pFile = path.join(pluginSrc, "bx01.md");
    fs.writeFileSync(pFile, mk("BX-01", "bx01", "PLUGIN BX-01 TEXT"));
    fs.writeFileSync(path.join(pluginSrc, "same-path.md"), mk("BX-02", "bx02", "PLUGIN SAME-PATH"));
    fs.writeFileSync(path.join(projSrc, "override.md"), mk("BX-01", "bx01", "PROJECT BX-01 TEXT"));
    fs.writeFileSync(path.join(projSrc, "same-path.md"), mk("BX-02", "bx02", "PROJECT SAME-PATH"));
    fs.writeFileSync(path.join(projSrc, "only.md"), mk("BX-03", "bx03", "PROJECT ONLY BX-03"));

    const noOverlay = compileGraph({
      sourcesDir: path.join(tmp, "plugin-src"),
      indexDir: path.join(tmp, "idx1"),
    }).graph;
    expect(noOverlay.meta.sourceHash).toBe(
      computeSourceHash(path.join(tmp, "plugin-src"), [pFile, path.join(pluginSrc, "same-path.md")]),
    );

    const layered = compileGraph({
      sourcesDir: path.join(tmp, "plugin-src"),
      projectSourcesDir: path.join(tmp, "proj-src"),
      indexDir: path.join(tmp, "idx2"),
    }).graph;
    expect(layered.meta.sourceHash).not.toBe(noOverlay.meta.sourceHash);
    expect(layered.diagnostics.filter((d) => d.code === "DUPLICATE_UID")).toEqual([]);
    expect(layered.diagnostics.filter((d) => d.code === "SHADOWED_BY_PROJECT")).toHaveLength(2);
    expect(layered.nodes.find((n) => n.uid === "backend:BX-01")?.summary).toContain("PROJECT BX-01");
    expect(layered.nodes.find((n) => n.uid === "backend:BX-02")?.summary).toContain("PROJECT SAME-PATH");
    expect(layered.nodes.find((n) => n.uid === "backend:BX-03")).toBeDefined();

    fs.writeFileSync(path.join(pluginSrc, "dup.md"), mk("BX-01", "bx01", "DUP IN PLUGIN"));
    const dupGraph = compileGraph({
      sourcesDir: path.join(tmp, "plugin-src"),
      indexDir: path.join(tmp, "idx3"),
    }).graph;
    expect(dupGraph.diagnostics.some((d) => d.code === "DUPLICATE_UID")).toBe(true);
  });

  it("claims once per session atomically", () => {
    const stateDir = makeTempDir();
    expect(claimOncePerSession(stateDir, "harvest", "s1")).toBe(true);
    expect(claimOncePerSession(stateDir, "harvest", "s1")).toBe(false);
    expect(claimOncePerSession(stateDir, "harvest", "s2")).toBe(true);
    expect(claimOncePerSession(stateDir, "other", "s1")).toBe(true);
  });
});
