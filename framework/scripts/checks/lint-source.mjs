/**
 * Lightweight zero-dependency static source lint for Buzzwords framework.
 * Checks critical safety invariants across src/ and scripts/ without pulling ESLint bloat.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frameworkDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "node_modules" || ent.name === "dist") continue;
      walk(abs, out);
    } else if (/\.(ts|mjs|js)$/.test(ent.name)) {
      out.push(abs);
    }
  }
  return out;
}

const files = [
  ...walk(path.join(frameworkDir, "src")),
  ...walk(path.join(frameworkDir, "scripts")),
];

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

const findings = [];
for (const file of files) {
  const rel = path.relative(frameworkDir, file).replace(/\\/g, "/");
  const lines = stripComments(fs.readFileSync(file, "utf8")).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const ln = i + 1;

    if (rel !== "scripts/checks/lint-source.mjs") {
      if (/\beval\s*\(/.test(line) || /\bnew\s+Function\s*\(/.test(line)) {
        findings.push(`${rel}:${ln} dynamic code execution (eval/new Function)`);
      }
      if (/\.innerHTML\s*=/.test(line) || /\bdangerouslySetInnerHTML\b/.test(line)) {
        findings.push(`${rel}:${ln} unsafe raw HTML sink`);
      }
      if (/\b(?:exec|execSync)\s*\(/.test(line)) {
        findings.push(`${rel}:${ln} shell execution (prefer execFile/spawnSync with argv array)`);
      }
      // Prevent stray stdout writes in hook/runtime/pack-core modules (only hook-command.ts emits encoded hook JSON)
      if (/^src\/(hosts|hooks|telemetry)\//.test(rel) || rel === "src/packs/manager.ts" || rel === "src/packs/security.ts") {
        if (/\bconsole\.log\s*\(/.test(line)) {
          findings.push(`${rel}:${ln} console.log inside ${rel.split("/")[1]} module (stdout reserved for hook JSON)`);
        } else if (rel !== "src/hosts/hook-command.ts" && /\bprocess\.stdout\.write\s*\(/.test(line)) {
          findings.push(`${rel}:${ln} process.stdout.write outside hook-command.ts`);
        }
      }
    }
  }
}

if (findings.length > 0) {
  console.error("[-] Source lint FAILED:");
  for (const f of findings) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`[+] Source lint PASSED (${files.length} files checked).`);
