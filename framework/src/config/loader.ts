import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import {
  BuzzwordsConfigSchema,
  type ResolvedBuzzwordsConfig,
} from "../schemas/config.js";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_CONFIG_PATH = path.resolve(
  MODULE_DIR,
  "../../buzzwords.config.yaml",
);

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
