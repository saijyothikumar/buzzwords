import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const checksDir = path.dirname(fileURLToPath(import.meta.url));
const frameworkDir = path.resolve(checksDir, "../..");
const repoRoot = path.resolve(frameworkDir, "..");
const pluginDir = path.join(repoRoot, "plugin");
const fixturesDir = path.join(frameworkDir, "tests/fixtures/sources");
const schemasDir = path.join(checksDir, "schemas");
const workDir = path.join(os.tmpdir(), `bw-check-hosts-${process.pid}`);

const req = createRequire(path.join(frameworkDir, "package.json"));
const Ajv2020 = req("ajv/dist/2020");
const AjvDraft7 = req("ajv");

let failures = 0;
function check(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function cleanEnv(extra) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (k.startsWith("CLAUDE") || k.startsWith("PLUGIN") || k.startsWith("BUZZWORDS")) continue;
    env[k] = v;
  }
  return { ...env, ...extra };
}

function runHandler(command, args, { cwd, env, stdin }) {
  return spawnSync(command, args, {
    cwd,
    env,
    input: stdin,
    encoding: "utf8",
    timeout: 15000,
  });
}

fs.rmSync(workDir, { recursive: true, force: true });
fs.mkdirSync(workDir, { recursive: true });

try {
  const ajv2020 = new Ajv2020({ strict: false, allErrors: true });
  const ajv7 = new AjvDraft7({ strict: false, allErrors: true, validateFormats: false });

  const apPluginSchema = readJson(path.join(schemasDir, "agent-plugins-plugin.schema.json"));
  const apHooksSchema = readJson(path.join(schemasDir, "agent-plugins-hooks.schema.json"));
  const ccManifestSchema = readJson(path.join(schemasDir, "claude-code-plugin-manifest.json"));
  const ccMarketplaceSchema = readJson(path.join(schemasDir, "claude-code-marketplace.json"));
  const ccSettingsSchema = readJson(path.join(schemasDir, "claude-code-settings.json"));

  const apPlugin = readJson(path.join(pluginDir, "plugin.json"));
  const apHooks = readJson(path.join(pluginDir, "hooks.json"));
  const ccManifest = readJson(path.join(pluginDir, ".claude-plugin/plugin.json"));
  const ccHooks = readJson(path.join(pluginDir, "hooks/hooks.json"));
  const ccMarketplace = readJson(path.join(repoRoot, ".claude-plugin/marketplace.json"));

  const vApPlugin = ajv2020.compile(apPluginSchema);
  check("agent-plugins plugin.json schema", vApPlugin(apPlugin), JSON.stringify(vApPlugin.errors ?? ""));

  const extKeys = Object.keys(apPlugin.extensions ?? {});
  const reverseDomainOk = extKeys.length > 0 && extKeys.every((k) => /^[a-z0-9-]+(\.[a-z0-9-]+){2,}$/.test(k));
  check("agent-plugins extension reverse-domain namespace", reverseDomainOk, extKeys.join(", "));

  const vApHooks = ajv2020.compile(apHooksSchema);
  check("agent-plugins hooks.json schema", vApHooks(apHooks), JSON.stringify(vApHooks.errors ?? ""));

  const allApHandlers = Object.values(apHooks.hooks).flat();
  const apCmdOk = allApHandlers.every((h) => !/\s|\$\{/.test(h.command));
  check("agent-plugins command is single token without placeholders", apCmdOk);

  const apArgsOk = allApHandlers.every((h) =>
    (h.args ?? []).every((a) => {
      const tokens = a.match(/\$\{[^}]+\}/g) ?? [];
      return tokens.every((t) => t === "${PLUGIN_ROOT}" || t === "${PLUGIN_DATA}");
    }),
  );
  check("agent-plugins args use only PLUGIN_ROOT or PLUGIN_DATA", apArgsOk);

  const vCcManifest = ajv7.compile(ccManifestSchema);
  check("claude-code plugin.json schema", vCcManifest(ccManifest), JSON.stringify(vCcManifest.errors ?? ""));
  check("claude-code plugin.json omits hooks key", !Object.hasOwn(ccManifest, "hooks"));

  const vCcHooks = ajv7.compile({
    ...ccSettingsSchema,
    $ref: "#/properties/hooks",
  });
  check("claude-code hooks/hooks.json schema", vCcHooks(ccHooks.hooks), JSON.stringify(vCcHooks.errors ?? ""));

  const allCcHandlers = Object.values(ccHooks.hooks).flatMap((groups) => groups.flatMap((g) => g.hooks));
  const ccArgOk = allCcHandlers.every((h) => (h.args?.[0] ?? "").startsWith("${CLAUDE_PLUGIN_ROOT}/"));
  check("claude-code handler arg starts with ${CLAUDE_PLUGIN_ROOT}/", ccArgOk);

  const vCcMarketplace = ajv7.compile(ccMarketplaceSchema);
  check("claude-code marketplace.json schema", vCcMarketplace(ccMarketplace), JSON.stringify(vCcMarketplace.errors ?? ""));

  const demoCfg = path.join(workDir, "demo.config.yaml");
  const badCfg = path.join(workDir, "bad.config.yaml");
  const apData = path.join(workDir, "ap-data");
  const ccData = path.join(workDir, "cc-data");
  fs.mkdirSync(apData, { recursive: true });
  fs.mkdirSync(ccData, { recursive: true });
  fs.writeFileSync(
    demoCfg,
    [
      "configVersion: 1",
      "paths:",
      `  sourcesDir: ${JSON.stringify(fixturesDir)}`,
      `  indexDir: ${JSON.stringify(path.join(workDir, "index"))}`,
      `  stateDir: ${JSON.stringify(path.join(workDir, "state"))}`,
      "review:",
      "  autoTriggerHarvester: true",
      "decision:",
      "  enabled: false",
    ].join("\n") + "\n",
    "utf8",
  );
  fs.writeFileSync(badCfg, "configVersion: [unclosed yaml\n", "utf8");

  const apEnv = cleanEnv({ BUZZWORDS_CONFIG: demoCfg, PLUGIN_DATA: apData, PLUGIN_ROOT: pluginDir });
  const ccEnv = cleanEnv({ BUZZWORDS_CONFIG: demoCfg, CLAUDE_PLUGIN_DATA: ccData, CLAUDE_PLUGIN_ROOT: pluginDir });

  const apOutValid = (defName, text) => {
    if (text === "") return true;
    const fn = ajv2020.getSchema(`${apHooksSchema.$id}#/$defs/${defName}`);
    if (!fn) throw new Error(`Missing schema def: ${defName}`);
    return fn(JSON.parse(text));
  };

  const apCases = [
    ["SessionStart", "sessionStartOutput", { session_id: "s1", cwd: workDir }, false],
    ["UserPromptSubmit", "userPromptSubmitOutput", { session_id: "s1", cwd: workDir, prompt: "add snappy button press animation" }, false],
    ["UserPromptSubmit", "userPromptSubmitOutput", { session_id: "s1", cwd: workDir, prompt: "recommend a pasta recipe for dinner" }, true],
    ["Stop", "stopOutput", { session_id: "s1", cwd: workDir, continuation_active: false }, false],
    ["Stop", "stopOutput", { session_id: "s1", cwd: workDir, continuation_active: true }, true],
  ];

  for (const [ev, outDef, payload, expectEmpty] of apCases) {
    const h = apHooks.hooks[ev][0];
    const args = h.args.map((a) => a.replaceAll("${PLUGIN_ROOT}", pluginDir));
    const r = runHandler(h.command, args, { cwd: pluginDir, env: apEnv, stdin: JSON.stringify(payload) });
    const out = r.stdout.trim();
    const ok = r.status === 0 && (expectEmpty ? out === "" : out !== "" && apOutValid(outDef, out));
    check(`agent-plugins live ${ev} (expectEmpty=${expectEmpty})`, ok, `status=${r.status} out=${out.slice(0, 80)}`);
  }

  const apStart = apHooks.hooks.SessionStart[0];
  const apStartArgs = apStart.args.map((a) => a.replaceAll("${PLUGIN_ROOT}", pluginDir));
  const rMalformed = runHandler(apStart.command, apStartArgs, { cwd: pluginDir, env: apEnv, stdin: "{not json" });
  check("agent-plugins malformed stdin exits 0 with empty stdout", rMalformed.status === 0 && rMalformed.stdout.trim() === "");

  const rBadCfg = runHandler(apStart.command, apStartArgs, {
    cwd: pluginDir,
    env: cleanEnv({ BUZZWORDS_CONFIG: badCfg, PLUGIN_DATA: apData }),
    stdin: "{}",
  });
  check("agent-plugins invalid config exits 0 with empty stdout", rBadCfg.status === 0 && rBadCfg.stdout.trim() === "");

  const ccCases = [
    ["SessionStart", { session_id: "c1", cwd: workDir, hook_event_name: "SessionStart", source: "startup" }, false],
    ["UserPromptSubmit", { session_id: "c1", cwd: workDir, hook_event_name: "UserPromptSubmit", prompt: "add snappy button press animation" }, false],
    ["UserPromptSubmit", { session_id: "c1", cwd: workDir, hook_event_name: "UserPromptSubmit", prompt: "recommend a pasta recipe for dinner" }, true],
    ["Stop", { session_id: "c1", cwd: workDir, hook_event_name: "Stop", stop_hook_active: false }, false],
    ["Stop", { session_id: "c1", cwd: workDir, hook_event_name: "Stop", stop_hook_active: true }, true],
  ];

  for (const [ev, payload, expectEmpty] of ccCases) {
    const h = ccHooks.hooks[ev][0].hooks[0];
    const args = h.args.map((a) => a.replaceAll("${CLAUDE_PLUGIN_ROOT}", pluginDir));
    const r = runHandler(h.command, args, { cwd: workDir, env: ccEnv, stdin: JSON.stringify(payload) });
    const out = r.stdout.trim();
    let valid = false;
    if (out === "") {
      valid = expectEmpty;
    } else if (!expectEmpty) {
      const obj = JSON.parse(out);
      valid =
        (obj.hookSpecificOutput?.hookEventName === ev && typeof obj.hookSpecificOutput?.additionalContext === "string") ||
        (obj.decision === "block" && typeof obj.reason === "string");
    }
    check(`claude-code live ${ev} (expectEmpty=${expectEmpty})`, r.status === 0 && valid, `status=${r.status} out=${out.slice(0, 80)}`);
  }

  const agyDir = path.join(repoRoot, "plugin-antigravity");
  const agyManifest = readJson(path.join(agyDir, "plugin.json"));
  const agyHooks = readJson(path.join(agyDir, "hooks.json"));
  check("antigravity plugin.json has name", agyManifest.name === "buzzwords");
  check("antigravity hooks.json uses named-hook buzzwords map", Boolean(agyHooks.buzzwords?.PreInvocation && agyHooks.buzzwords?.SessionStart && agyHooks.buzzwords?.Stop));
  const agyEnv = cleanEnv({ BUZZWORDS_CONFIG: demoCfg, PLUGIN_DATA: path.join(workDir, "agy-data") });
  fs.mkdirSync(agyEnv.PLUGIN_DATA, { recursive: true });
  const agyCases = [
    ["SessionStart", { conversationId: "a1", workspacePaths: [workDir], cwd: workDir }, false],
    ["PreInvocation", { conversationId: "a1", workspacePaths: [workDir], cwd: workDir, lastUserInput: "add snappy button press animation", invocationNum: 0 }, false],
    ["PreInvocation", { conversationId: "a1", workspacePaths: [workDir], cwd: workDir, lastUserInput: "add snappy button press animation", invocationNum: 1 }, true],
    ["PreInvocation", { conversationId: "a1", workspacePaths: [workDir], cwd: workDir, lastUserInput: "recommend a pasta recipe for dinner", invocationNum: 0 }, true],
    ["Stop", { conversationId: "a1", workspacePaths: [workDir], cwd: workDir, continuationActive: false }, false],
    ["Stop", { conversationId: "a1", workspacePaths: [workDir], cwd: workDir, continuationActive: true }, true],
  ];
  for (const [ev, payload, expectEmpty] of agyCases) {
    const cmd = agyHooks.buzzwords[ev][0].command;
    const parts = cmd.split(" ");
    const r = runHandler(parts[0], parts.slice(1), { cwd: agyDir, env: agyEnv, stdin: JSON.stringify(payload) });
    const out = r.stdout.trim();
    let valid = false;
    if (out === "") valid = expectEmpty;
    else if (!expectEmpty) {
      const obj = JSON.parse(out);
      valid =
        (ev === "Stop" && obj.decision === "continue" && typeof obj.reason === "string") ||
        (Array.isArray(obj.injectSteps) && !Object.hasOwn(obj, "additionalContext") && !Object.hasOwn(obj, "additional_context"));
    }
    check(`antigravity live ${ev} (expectEmpty=${expectEmpty})`, r.status === 0 && valid, `status=${r.status} out=${out.slice(0, 80)}`);
  }

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} FAILURE(S)`);
  if (failures > 0) process.exitCode = 1;
} finally {
  fs.rmSync(workDir, { recursive: true, force: true });
}
