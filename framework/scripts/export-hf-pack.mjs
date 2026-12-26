/**
 * Offline exporter that builds versioned, SHA-256-verified Hugging Face pack bundles
 * (single bundle.json + pack.manifest.json per pack version) plus catalog.json and HF dataset card README.md.
 *
 * Defaults to exporting from framework/tests/fixtures/eval/corpus-100/ into ../scratch/hf-export/
 * as a `core` virtual bundle + individual domain packs (keeping MIT / CC BY-SA clearly labeled).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frameworkDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(frameworkDir, "..");

function parseArg(prefix) {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
}

const srcRoot = path.resolve(parseArg("--src=") ?? path.join(frameworkDir, "tests/fixtures/eval/corpus-100"));
const outRoot = path.resolve(parseArg("--out=") ?? path.join(repoRoot, "scratch/hf-export"));
const version = parseArg("--version=") ?? "0.1.0";
const hfRepo = parseArg("--repo=") ?? "SaiSurla/buzzwords-packs";
const nowIso = new Date().toISOString();

function sha256(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function collectFiles(dir, baseDir = dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...collectFiles(abs, baseDir));
    } else if (/\.(md|yaml|yml)$/i.test(ent.name)) {
      out.push({ abs, relPath: path.relative(baseDir, abs).replace(/\\/g, "/") });
    }
  }
  return out;
}

function extractLicenses(files) {
  const lics = new Set();
  for (const f of files) {
    if (!f.relPath.endsWith(".md")) continue;
    const text = fs.readFileSync(f.abs, "utf8");
    const m = text.match(/^\s*license:\s*(.+)$/m);
    if (m) lics.add(m[1].trim().replace(/^["']|["']$/g, ""));
  }
  if (lics.size === 0) return { license: "MIT", shareAlike: false };
  const joined = [...lics].sort().join("; ");
  const shareAlike = /cc[\s-]*by[\s-]*sa/i.test(joined);
  return { license: joined.slice(0, 110), shareAlike };
}

function extractAttributions(files) {
  const byRepo = new Map();
  for (const f of files) {
    if (!f.relPath.endsWith(".md")) continue;
    const text = fs.readFileSync(f.abs, "utf8");
    const urlM = text.match(/^\s*url:\s*["']?(https:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/blob\/([0-9a-f]{40})\/[^"'\s]+)/m);
    const licM = text.match(/^\s*license:\s*(.+)$/m);
    if (urlM) {
      const repo = urlM[2];
      if (!byRepo.has(repo)) {
        byRepo.set(repo, {
          repo,
          commitSha: urlM[3],
          license: (licM?.[1] ?? "See upstream repository").trim().replace(/^["']|["']$/g, "").slice(0, 110),
          url: `https://github.com/${repo}`,
        });
      }
    }
  }
  return [...byRepo.values()].sort((a, b) => a.repo.localeCompare(b.repo));
}

fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(outRoot, { recursive: true });

const CORE_DOMAINS = ["frontend", "api", "database", "security", "reporting"];
const domainDirs = fs
  .readdirSync(srcRoot, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const catalogPacks = [];
const exportedSummary = [];

for (const dom of domainDirs) {
  const domDir = path.join(srcRoot, dom);
  const rawFiles = collectFiles(domDir, srcRoot);
  const mdCount = rawFiles.filter((f) => f.relPath.endsWith(".md")).length;
  if (mdCount === 0) continue;

  const bundleFiles = rawFiles.map((f) => {
    const content = fs.readFileSync(f.abs, "utf8").replace(/\r\n/g, "\n");
    return { relPath: f.relPath, content, sha256: sha256(content) };
  });
  const bundleObj = {
    schemaVersion: "1.0.0",
    packId: dom,
    version,
    files: bundleFiles,
  };
  const bundleJson = JSON.stringify(bundleObj, null, 2) + "\n";
  const bundleBuf = Buffer.from(bundleJson, "utf8");
  const { license, shareAlike } = extractLicenses(rawFiles);
  const attributions = extractAttributions(rawFiles);

  const packOutDir = path.join(outRoot, "packs", dom, `v${version}`);
  fs.mkdirSync(packOutDir, { recursive: true });
  fs.writeFileSync(path.join(packOutDir, "bundle.json"), bundleBuf);

  const manifest = {
    schemaVersion: "1.0.0",
    id: dom,
    version,
    title: `Buzzwords ${dom.charAt(0).toUpperCase() + dom.slice(1)} Pack`,
    description: `Curated ${dom} engineering checklists and rules for Buzzwords.`,
    engineSchemaVersion: "1.0.0",
    minEngineVersion: "0.5.0",
    license,
    shareAlike,
    domains: [dom],
    entryCount: mdCount,
    bundleFile: "bundle.json",
    bundleBytes: bundleBuf.byteLength,
    bundleSha256: sha256(bundleBuf),
    attributions,
    includes: [],
    publishedAt: nowIso,
  };
  fs.writeFileSync(path.join(packOutDir, "pack.manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

  catalogPacks.push({
    id: dom,
    version,
    title: manifest.title,
    description: manifest.description,
    license,
    shareAlike,
    entryCount: mdCount,
    domains: [dom],
    includes: [],
    manifestPath: `packs/${dom}/v${version}/pack.manifest.json`,
  });
  exportedSummary.push({ id: dom, entries: mdCount, bytes: bundleBuf.byteLength, shareAlike });
}

// Add virtual meta-pack `core` bundling the 5 core engineering domains (easy to change granularity later!)
const availableCore = CORE_DOMAINS.filter((d) => catalogPacks.some((p) => p.id === d));
if (availableCore.length > 0) {
  catalogPacks.unshift({
    id: "core",
    version,
    title: "Buzzwords Core Bundle",
    description: "Virtual meta-pack bundling core frontend, API, database, security, and reporting rules.",
    license: "Mixed upstream (see each included pack manifest)",
    shareAlike: catalogPacks.some((p) => availableCore.includes(p.id) && p.shareAlike),
    entryCount: 0,
    domains: availableCore,
    includes: availableCore,
  });
}

const catalog = {
  schemaVersion: "1.0.0",
  repo: hfRepo,
  updatedAt: nowIso,
  packs: catalogPacks,
};
fs.writeFileSync(path.join(outRoot, "catalog.json"), JSON.stringify(catalog, null, 2) + "\n", "utf8");

// Write clean Hugging Face Dataset Card README.md
const tableRows = catalogPacks.map((p) =>
  `| \`${p.id}\` | \`${p.version}\` | ${p.includes.length ? `meta-pack (${p.includes.join(", ")})` : `${p.entryCount} rules`} | ${p.license}${p.shareAlike ? " (ShareAlike)" : ""} |`,
);
const readme = [
  "---",
  "pretty_name: Buzzwords Knowledge Packs",
  "license: other",
  "tags:",
  "  - software-engineering",
  "  - checklists",
  "  - buzzwords",
  "  - agent-tools",
  "---",
  "",
  "# Buzzwords Knowledge Packs",
  "",
  "Decoupled, versioned, integrity-verified engineering knowledge packs for [Buzzwords](https://github.com/saijyothikumar/buzzwords) (`v0.5.0+`).",
  "",
  "Each concrete pack version ships as a single `bundle.json` plus `pack.manifest.json` (SHA-256 verified, pure declarative `.md`/`.yaml` rules only — zero scripts or binaries).",
  "",
  "## Available Packs",
  "",
  "| Pack | Version | Contents | License |",
  "| :--- | :---: | :--- | :--- |",
  ...tableRows,
  "",
  "## Install (Pinned Immutable Commit SHA)",
  "",
  "```bash",
  "node plugin/bin/buzzwords.mjs pack install core --sha <40-char-hf-commit-sha>",
  "node plugin/bin/buzzwords.mjs pack install api --sha <40-char-hf-commit-sha>",
  "node plugin/bin/buzzwords.mjs pack verify",
  "```",
  "",
  "## Attribution & Licensing",
  "",
  "Each `pack.manifest.json` records exact upstream repository URLs, pinned commit SHAs, and SPDX license metadata. ShareAlike (`CC BY-SA 4.0`) sources are explicitly tagged with `shareAlike: true`.",
  "",
].join("\n");
fs.writeFileSync(path.join(outRoot, "README.md"), readme, "utf8");

console.log(JSON.stringify({ outRoot, version, repo: hfRepo, packs: catalogPacks.length, exported: exportedSummary }, null, 2));
