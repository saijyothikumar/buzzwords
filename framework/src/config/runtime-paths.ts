import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";

export function findProjectSources(startDir: string | undefined, relDir: string | undefined): string | undefined {
  if (!startDir?.trim() || !relDir?.trim()) return undefined;
  let current = path.resolve(startDir);
  while (true) {
    const candidate = path.resolve(current, relDir);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      return candidate;
    }
    if (fs.existsSync(path.join(current, ".git"))) {
      return undefined;
    }
    const parent = path.dirname(current);
    if (parent === current) return undefined;
    current = parent;
  }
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

function overlayCacheKey(overlayPath: string): string {
  const normalized = process.platform === "win32" ? overlayPath.toLowerCase() : overlayPath;
  return crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 12);
}

export interface RuntimePathOptions {
  dataDir?: string;
  projectDir?: string;
}

export function withRuntimePaths(
  config: ResolvedBuzzwordsConfig,
  options: RuntimePathOptions,
): ResolvedBuzzwordsConfig {
  const rawOverlay = findProjectSources(options.projectDir, config.paths.projectSourcesDir);
  const pluginSourcesNorm = path.resolve(config.resolvedPaths.sourcesDir);
  const overlay =
    rawOverlay &&
    (process.platform === "win32"
      ? rawOverlay.toLowerCase() !== pluginSourcesNorm.toLowerCase()
      : rawOverlay !== pluginSourcesNorm)
      ? rawOverlay
      : undefined;

  const stateDir = options.dataDir ? path.join(path.resolve(options.dataDir), "state") : config.resolvedPaths.stateDir;
  const baseIndexDir = options.dataDir
    ? path.join(path.resolve(options.dataDir), "index")
    : config.resolvedPaths.indexDir;
  const indexDir = overlay ? path.join(baseIndexDir, "projects", overlayCacheKey(overlay)) : baseIndexDir;

  return {
    ...config,
    resolvedPaths: {
      sourcesDir: config.resolvedPaths.sourcesDir,
      projectSourcesDir: overlay,
      indexDir,
      stateDir,
      parkingDir: path.join(stateDir, "parking"),
      telemetryFile: path.join(stateDir, "telemetry.jsonl"),
      activeChecklistFile: path.join(stateDir, "active-checklist.json"),
    },
  };
}
