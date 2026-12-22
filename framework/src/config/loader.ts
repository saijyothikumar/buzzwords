import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import {
  BuzzwordsConfigSchema,
  type ResolvedBuzzwordsConfig,
} from "../schemas/config.js";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));

function resolveDefaultConfigPath(): string {
  let dir = MODULE_DIR;
  for (let i = 0; i <= 4; i++) {
    const candidate = path.join(dir, "buzzwords.config.yaml");
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(MODULE_DIR, "../../buzzwords.config.yaml");
}

export const DEFAULT_CONFIG_PATH = resolveDefaultConfigPath();

export function loadConfig(configPath?: string): ResolvedBuzzwordsConfig {
  const envPath = process.env.BUZZWORDS_CONFIG;
  const targetPath = path.resolve(configPath ?? envPath ?? DEFAULT_CONFIG_PATH);

  let rawData: unknown = { configVersion: 1 };
  if (fs.existsSync(targetPath)) {
    const content = fs.readFileSync(targetPath, "utf8");
    const ext = path.extname(targetPath).toLowerCase();
    rawData = ext === ".json" ? JSON.parse(content) : parseYaml(content);
  } else if (configPath || envPath) {
    throw new Error(`Config file not found: ${targetPath}`);
  }

  const parsed = BuzzwordsConfigSchema.parse(rawData ?? { configVersion: 1 });
  const baseDir = path.dirname(targetPath);

  const sourcesDir = path.resolve(baseDir, parsed.paths.sourcesDir);
  const indexDir = path.resolve(baseDir, parsed.paths.indexDir);
  const stateDir = path.resolve(baseDir, parsed.paths.stateDir);

  if (sourcesDir === indexDir || sourcesDir === stateDir || indexDir === stateDir) {
    throw new Error("Config paths.sourcesDir, paths.indexDir, and paths.stateDir must be distinct directories.");
  }
  const inc = new Set(parsed.selection.includeDomains.map((d) => d.toLowerCase()));
  const overlap = parsed.selection.excludeDomains.filter((d) => inc.has(d.toLowerCase()));
  if (overlap.length > 0) {
    throw new Error(`Contradictory domain filters in config (both included and excluded): ${overlap.join(", ")}`);
  }

  return {
    ...parsed,
    configPath: targetPath,
    baseDir,
    resolvedPaths: {
      sourcesDir,
      indexDir,
      stateDir,
      parkingDir: path.join(stateDir, "parking"),
      telemetryFile: path.join(stateDir, "telemetry.jsonl"),
      activeChecklistFile: path.join(stateDir, "active-checklist.json"),
    },
  };
}
