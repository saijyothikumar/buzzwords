// Single source of truth for generated host manifests. Edit here, then run `npm run manifests`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pkgPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));

export const plugin = {
  name: "buzzwords",
  displayName: "Buzzwords",
  version: pkg.version,
  description:
    "Selects compact, budgeted engineering micro-checklists from a compiled knowledge graph and stages reusable session learnings for human-approved review.",
  license: "MIT",
  repository: "https://github.com/saijyothikumar/buzzwords",
  homepage: "https://github.com/saijyothikumar/buzzwords#readme",
  author: { name: "Sai Jyothi Kumar" },
  keywords: ["checklist", "engineering", "context", "hooks", "knowledge-graph"],
};

export const extension = {
  namespace: "io.github.saijyothikumar.buzzwords",
  data: {
    configFile: "./buzzwords.config.yaml",
    graphSchemaVersion: "1.0.0",
  },
};

export const entry = "bin/buzzwords.mjs";

export const marketplace = {
  name: "buzzwords",
  owner: { name: "Sai Jyothi Kumar" },
  pluginSource: "./plugin",
};

export const events = [
  { name: "SessionStart", matcher: "startup|clear|compact", timeoutSec: 15 },
  { name: "UserPromptSubmit", timeoutSec: 10 },
  { name: "Stop", timeoutSec: 10 },
];
