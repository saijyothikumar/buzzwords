import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ProjectScope, ResolvedBuzzwordsConfig } from "../schemas/config.js";

const PROJECT_MARKER_REL = path.join(".buzzwords", "project.yaml");

function canonicalizePath(targetPath: string): string {
  const abs = path.resolve(targetPath);
  try {
    return typeof fs.realpathSync.native === "function"
      ? fs.realpathSync.native(abs)
      : fs.realpathSync(abs);
  } catch {
    return abs;
  }
}

function normForCompare(targetPath: string): string {
  const resolved = canonicalizePath(targetPath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function isSameOrInside(child: string, parent: string): boolean {
  const c = normForCompare(child);
  const p = normForCompare(parent);
  return c === p || c.startsWith(p.endsWith(path.sep) ? p : p + path.sep);
}

function hashProjectRoot(rootPath: string): string {
  return crypto.createHash("sha256").update(normForCompare(rootPath)).digest("hex").slice(0, 16);
}

function findGitWorktreeRoot(startDir: string): string | undefined {
  let current = canonicalizePath(startDir);
  while (true) {
    if (fs.existsSync(path.join(current, ".git"))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) return undefined;
    current = parent;
  }
}

function findOverlayWithinRoot(
  startDir: string,
  rootDir: string,
  relOverlayDir: string | undefined,
): string | undefined {
  if (!relOverlayDir?.trim()) return undefined;
  let current = isSameOrInside(startDir, rootDir) ? canonicalizePath(startDir) : canonicalizePath(rootDir);
  const rootNorm = normForCompare(rootDir);
  while (true) {
    const candidate = path.resolve(current, relOverlayDir);
    if (isSameOrInside(candidate, rootDir) && fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      return canonicalizePath(candidate);
    }
    if (normForCompare(current) === rootNorm) return undefined;
    const parent = path.dirname(current);
    if (parent === current) return undefined;
    current = parent;
  }
}

export function findProjectSources(startDir: string | undefined, relDir: string | undefined): string | undefined {
  if (!startDir?.trim() || !relDir?.trim()) return undefined;
  const start = canonicalizePath(startDir);
  const gitRoot = findGitWorktreeRoot(start);
  if (gitRoot) {
    return findOverlayWithinRoot(start, gitRoot, relDir);
  }
  const candidate = path.resolve(start, relDir);
  if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
    return canonicalizePath(candidate);
  }
  return undefined;
}

export interface ProjectScopeOptions {
  projectDir?: string;
  explicitProjectRoot?: string;
  workspaceRoot?: string;
  relOverlayDir?: string;
  excludeSourcesDir?: string;
}

export function resolveProjectScope(options: ProjectScopeOptions): ProjectScope {
  const { projectDir, explicitProjectRoot, workspaceRoot, relOverlayDir, excludeSourcesDir } = options;

  const filterOverlay = (candidate: string | undefined): string | undefined => {
    if (!candidate) return undefined;
    if (excludeSourcesDir && normForCompare(candidate) === normForCompare(excludeSourcesDir)) {
      return undefined;
    }
    return candidate;
  };

  if (explicitProjectRoot?.trim()) {
    const root = canonicalizePath(explicitProjectRoot);
    const start = projectDir?.trim() ? projectDir : root;
    const overlayDir = filterOverlay(findOverlayWithinRoot(start, root, relOverlayDir));
    return { root, key: hashProjectRoot(root), mode: "explicit", overlayDir };
  }

  const targetDir = projectDir?.trim() || workspaceRoot?.trim();
  if (!targetDir) {
    return { mode: "unbound" };
  }
  const canonicalTarget = canonicalizePath(targetDir);

  const gitRoot = findGitWorktreeRoot(canonicalTarget);
  if (gitRoot && (!workspaceRoot || isSameOrInside(gitRoot, workspaceRoot))) {
    const overlayDir = filterOverlay(findOverlayWithinRoot(canonicalTarget, gitRoot, relOverlayDir));
    return { root: gitRoot, key: hashProjectRoot(gitRoot), mode: "git-worktree", overlayDir };
  }

  const homeNorm = normForCompare(os.homedir());
  if (workspaceRoot?.trim()) {
    const wsRoot = canonicalizePath(workspaceRoot);
    if (normForCompare(wsRoot) !== homeNorm) {
      const overlayDir = filterOverlay(findOverlayWithinRoot(canonicalTarget, wsRoot, relOverlayDir));
      return { root: wsRoot, key: hashProjectRoot(wsRoot), mode: "explicit", overlayDir };
    }
  }

  if (normForCompare(canonicalTarget) !== homeNorm) {
    const hasMarker = fs.existsSync(path.join(canonicalTarget, PROJECT_MARKER_REL));
    const localOverlay = filterOverlay(findOverlayWithinRoot(canonicalTarget, canonicalTarget, relOverlayDir));
    if (hasMarker || localOverlay) {
      return {
        root: canonicalTarget,
        key: hashProjectRoot(canonicalTarget),
        mode: "marker",
        overlayDir: localOverlay,
      };
    }
  }

  return { mode: "unbound" };
}

export function resolveCliDataDir(env: NodeJS.ProcessEnv = process.env): string {
  const override = env.BUZZWORDS_DATA?.trim();
  if (override) return path.resolve(override);
  if (process.platform === "win32") {
    const base = env.LOCALAPPDATA?.trim() || path.join(os.homedir(), "AppData", "Local");
    return path.join(base, "buzzwords");
  }
  const base = env.XDG_STATE_HOME?.trim() || path.join(os.homedir(), ".local", "state");
  return path.join(base, "buzzwords");
}

export interface RuntimePathOptions {
  dataDir?: string;
  projectDir?: string;
  explicitProjectRoot?: string;
  workspaceRoot?: string;
}

export function withRuntimePaths(
  config: ResolvedBuzzwordsConfig,
  options: RuntimePathOptions,
): ResolvedBuzzwordsConfig {
  const projectScope = resolveProjectScope({
    projectDir: options.projectDir,
    explicitProjectRoot: options.explicitProjectRoot,
    workspaceRoot: options.workspaceRoot,
    relOverlayDir: config.paths.projectSourcesDir,
    excludeSourcesDir: config.resolvedPaths.sourcesDir,
  });

  const baseDataDir = options.dataDir ? path.resolve(options.dataDir) : undefined;
  const baseStateDir = baseDataDir ? path.join(baseDataDir, "state") : config.resolvedPaths.stateDir;
  const baseIndexDir = baseDataDir ? path.join(baseDataDir, "index") : config.resolvedPaths.indexDir;

  const projectBaseDir =
    projectScope.key && baseDataDir ? path.join(baseDataDir, "projects", projectScope.key) : undefined;

  const stateDir = projectBaseDir ? path.join(projectBaseDir, "state") : baseStateDir;
  const indexDir =
    projectScope.overlayDir && projectBaseDir
      ? path.join(projectBaseDir, "index")
      : projectScope.overlayDir && projectScope.key
        ? path.join(baseIndexDir, "projects", projectScope.key)
        : baseIndexDir;

  return {
    ...config,
    projectScope,
    resolvedPaths: {
      sourcesDir: config.resolvedPaths.sourcesDir,
      projectSourcesDir: projectScope.overlayDir,
      indexDir,
      stateDir,
      parkingDir: path.join(stateDir, "parking"),
      telemetryFile: path.join(stateDir, "telemetry.jsonl"),
    },
  };
}
