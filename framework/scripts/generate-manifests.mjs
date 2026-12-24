import fs from "node:fs";
import path from "node:path";
import { entry, events, extension, marketplace, plugin } from "./hosts.definition.mjs";

function parseFlag(argv, name, fallback) {
  const idx = argv.indexOf(name);
  if (idx === -1) return fallback;
  return argv[idx + 1] ?? fallback;
}

const argv = process.argv.slice(2);
const checkOnly = argv.includes("--check");
const pluginDir = path.resolve(parseFlag(argv, "--plugin", "plugin"));
const repoRoot = path.resolve(parseFlag(argv, "--repo-root", process.cwd()));

const agentPluginsManifest = {
  $schema: "https://agent-plugins.org/schemas/1.1.0/plugin.schema.json",
  name: plugin.name,
  displayName: plugin.displayName,
  version: plugin.version,
  description: plugin.description,
  author: plugin.author,
  homepage: plugin.homepage,
  repository: plugin.repository,
  license: plugin.license,
  keywords: plugin.keywords,
  extensions: {
    [extension.namespace]: extension.data,
  },
};

const agentPluginsHooks = {
  $schema: "https://agent-plugins.org/schemas/1.1.0/hooks.schema.json",
  hooks: Object.fromEntries(
    events.map((ev) => [
      ev.name,
      [
        {
          command: "node",
          args: [`\${PLUGIN_ROOT}/${entry}`, "hook", "--host", "agent-plugins-1.1", ev.name],
        },
      ],
    ]),
  ),
};

const claudeManifest = {
  $schema: "https://json.schemastore.org/claude-code-plugin-manifest.json",
  name: plugin.name,
  version: plugin.version,
  description: plugin.description,
  author: plugin.author,
  homepage: plugin.homepage,
  repository: plugin.repository,
  license: plugin.license,
  keywords: plugin.keywords,
};

const claudeHooks = {
  description: "Buzzwords micro-checklist hooks (generated; edit hosts.definition.mjs)",
  hooks: Object.fromEntries(
    events.map((ev) => [
      ev.name,
      [
        {
          ...(ev.matcher ? { matcher: ev.matcher } : {}),
          hooks: [
            {
              type: "command",
              command: "node",
              args: [`\${CLAUDE_PLUGIN_ROOT}/${entry}`, "hook", "--host", "claude-code", ev.name],
              timeout: ev.timeoutSec,
            },
          ],
        },
      ],
    ]),
  ),
};

const claudeMarketplace = {
  $schema: "https://json.schemastore.org/claude-code-marketplace.json",
  name: marketplace.name,
  owner: marketplace.owner,
  plugins: [
    {
      name: plugin.name,
      source: marketplace.pluginSource,
      description: plugin.description,
    },
  ],
};

const antigravityDir = path.join(repoRoot, "plugin-antigravity");

const antigravityManifest = {
  name: plugin.name,
  author: plugin.author,
  homepage: plugin.homepage,
  repository: plugin.repository,
};

const antigravityHooks = {
  buzzwords: {
    SessionStart: [
      {
        type: "command",
        command: `node ${entry} hook --host antigravity SessionStart`,
        timeout: 15,
      },
    ],
    PreInvocation: [
      {
        type: "command",
        command: `node ${entry} hook --host antigravity PreInvocation`,
        timeout: 10,
      },
    ],
    Stop: [
      {
        type: "command",
        command: `node ${entry} hook --host antigravity Stop`,
        timeout: 10,
      },
    ],
  },
};

const targets = [
  [path.join(pluginDir, "plugin.json"), agentPluginsManifest],
  [path.join(pluginDir, "hooks.json"), agentPluginsHooks],
  [path.join(pluginDir, ".claude-plugin", "plugin.json"), claudeManifest],
  [path.join(pluginDir, "hooks", "hooks.json"), claudeHooks],
  [path.join(repoRoot, ".claude-plugin", "marketplace.json"), claudeMarketplace],
  [path.join(antigravityDir, "plugin.json"), antigravityManifest],
  [path.join(antigravityDir, "hooks.json"), antigravityHooks],
];

const sharedCopies = [
  [path.join(pluginDir, "bin", "buzzwords.mjs"), path.join(antigravityDir, "bin", "buzzwords.mjs")],
  [path.join(pluginDir, "buzzwords.config.yaml"), path.join(antigravityDir, "buzzwords.config.yaml")],
  [path.join(pluginDir, "skills", "buzzwords", "SKILL.md"), path.join(antigravityDir, "skills", "buzzwords", "SKILL.md")],
  [path.join(pluginDir, "sources", ".gitkeep"), path.join(antigravityDir, "sources", ".gitkeep")],
];

let staleCount = 0;
for (const [targetPath, data] of targets) {
  const expected = JSON.stringify(data, null, 2) + "\n";
  const rel = path.relative(repoRoot, targetPath).replace(/\\/g, "/");
  if (checkOnly) {
    const actual = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, "utf8") : null;
    if (actual !== expected) {
      console.log(`stale: ${rel}`);
      staleCount++;
    } else {
      console.log(`fresh: ${rel}`);
    }
  } else {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, expected, "utf8");
    console.log(`wrote ${rel}`);
  }
}

for (const [srcPath, dstPath] of sharedCopies) {
  if (!fs.existsSync(srcPath)) continue;
  const rel = path.relative(repoRoot, dstPath).replace(/\\/g, "/");
  const expected = fs.readFileSync(srcPath);
  if (checkOnly) {
    const actual = fs.existsSync(dstPath) ? fs.readFileSync(dstPath) : null;
    if (!actual || !actual.equals(expected)) {
      console.log(`stale: ${rel}`);
      staleCount++;
    } else {
      console.log(`fresh: ${rel}`);
    }
  } else {
    fs.mkdirSync(path.dirname(dstPath), { recursive: true });
    fs.writeFileSync(dstPath, expected);
    console.log(`synced ${rel}`);
  }
}

if (checkOnly && staleCount > 0) {
  process.exitCode = 1;
}
