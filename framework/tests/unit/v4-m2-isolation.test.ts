import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveProjectScope, withRuntimePaths } from "../../src/config/runtime-paths.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";

const tempDirs: string[] = [];
function makeTmp(prefix = "bw-m2-iso-"): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeBaseConfig(root: string): ResolvedBuzzwordsConfig {
  const parsed = BuzzwordsConfigSchema.parse({ configVersion: 1 });
  return {
    ...parsed,
    configPath: path.join(root, "buzzwords.config.yaml"),
    baseDir: root,
    resolvedPaths: {
      sourcesDir: path.join(root, "sources"),
      indexDir: path.join(root, "index"),
      stateDir: path.join(root, "state"),
      parkingDir: path.join(root, "state", "parking"),
      telemetryFile: path.join(root, "state", "telemetry.jsonl"),
    },
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("v0.4.0 Milestone 2 root-keyed project isolation", () => {
  it("isolates sibling Git repos even without overlays and keeps nested subdirs on the same key", () => {
    const root = makeTmp();
    const dataDir = path.join(root, "data");
    const repoA = path.join(root, "repo-a");
    const repoASub = path.join(repoA, "packages", "web");
    const repoB = path.join(root, "repo-b");
    fs.mkdirSync(path.join(repoA, ".git"), { recursive: true });
    fs.mkdirSync(repoASub, { recursive: true });
    fs.mkdirSync(path.join(repoB, ".git"), { recursive: true });

    const base = makeBaseConfig(root);
    const cfgA = withRuntimePaths(base, { dataDir, projectDir: repoA });
    const cfgASub = withRuntimePaths(base, { dataDir, projectDir: repoASub });
    const cfgB = withRuntimePaths(base, { dataDir, projectDir: repoB });

    expect(cfgA.projectScope?.mode).toBe("git-worktree");
    expect(cfgA.projectScope?.key).toBeTruthy();
    expect(cfgASub.projectScope?.key).toBe(cfgA.projectScope?.key);
    expect(cfgB.projectScope?.key).not.toBe(cfgA.projectScope?.key);

    // State/parking/telemetry isolated per project even with NO overlay
    expect(cfgA.resolvedPaths.stateDir).not.toBe(cfgB.resolvedPaths.stateDir);
    expect(cfgA.resolvedPaths.parkingDir).not.toBe(cfgB.resolvedPaths.parkingDir);
    expect(cfgA.resolvedPaths.telemetryFile).not.toBe(cfgB.resolvedPaths.telemetryFile);

    // Base index reused when no overlay exists
    expect(cfgA.resolvedPaths.indexDir).toBe(path.join(dataDir, "index"));
    expect(cfgB.resolvedPaths.indexDir).toBe(path.join(dataDir, "index"));
  });

  it("treats linked Git worktrees (.git file) as distinct project identities", () => {
    const root = makeTmp();
    const wt1 = path.join(root, "worktree-main");
    const wt2 = path.join(root, "worktree-feat");
    fs.mkdirSync(path.join(wt1, ".git"), { recursive: true });
    fs.mkdirSync(wt2, { recursive: true });
    fs.writeFileSync(path.join(wt2, ".git"), `gitdir: ${path.join(wt1, ".git", "worktrees", "feat")}\n`);

    const s1 = resolveProjectScope({ projectDir: wt1, relOverlayDir: ".buzzwords/sources" });
    const s2 = resolveProjectScope({ projectDir: wt2, relOverlayDir: ".buzzwords/sources" });
    expect(s1.mode).toBe("git-worktree");
    expect(s2.mode).toBe("git-worktree");
    expect(s1.key).not.toBe(s2.key);
  });

  it("does NOT leak an ancestor overlay into an unrelated non-Git descendant folder", () => {
    const root = makeTmp();
    const ancestorOverlay = path.join(root, ".buzzwords", "sources");
    const child = path.join(root, "scratch-project");
    fs.mkdirSync(ancestorOverlay, { recursive: true });
    fs.mkdirSync(child, { recursive: true });

    const scope = resolveProjectScope({ projectDir: child, relOverlayDir: ".buzzwords/sources" });
    expect(scope.mode).toBe("unbound");
    expect(scope.overlayDir).toBeUndefined();
    expect(scope.key).toBeUndefined();
  });

  it("honors explicit project root and non-Git .buzzwords/project.yaml marker strictly inside boundary", () => {
    const root = makeTmp();
    const explicit = path.join(root, "non-git-app");
    const nested = path.join(explicit, "src", "app");
    const overlay = path.join(explicit, ".buzzwords", "sources");
    fs.mkdirSync(nested, { recursive: true });
    fs.mkdirSync(overlay, { recursive: true });
    fs.writeFileSync(path.join(explicit, ".buzzwords", "project.yaml"), "name: demo\n");

    const byExplicit = resolveProjectScope({
      explicitProjectRoot: explicit,
      projectDir: nested,
      relOverlayDir: ".buzzwords/sources",
    });
    expect(byExplicit.mode).toBe("explicit");
    expect(byExplicit.overlayDir).toBe(fs.realpathSync.native(overlay));

    const byMarker = resolveProjectScope({
      projectDir: explicit,
      relOverlayDir: ".buzzwords/sources",
    });
    expect(byMarker.mode).toBe("marker");
    expect(byMarker.key).toBe(byExplicit.key);
  });
});
