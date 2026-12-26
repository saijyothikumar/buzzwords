import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const checksDir = path.dirname(fileURLToPath(import.meta.url));
const frameworkDir = path.resolve(checksDir, "../..");
const repoRoot = path.resolve(frameworkDir, "..");
const pluginDir = path.join(repoRoot, "plugin");
const fixturesDir = path.join(frameworkDir, "tests/fixtures/sources");
const workDir = path.join(os.tmpdir(), `bw-check-install-${process.pid}`);

let failures = 0;
function check(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}

function copyTree(src, dst, skipNames = new Set()) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipNames.has(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyTree(s, d, skipNames);
    else fs.copyFileSync(s, d);
  }
}

function hashTree(root) {
  const out = [];
  let bytes = 0;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(abs);
      else {
        const buf = fs.readFileSync(abs);
        bytes += buf.length;
        const rel = path.relative(root, abs).replace(/\\/g, "/");
        out.push(`${rel}:${crypto.createHash("sha256").update(buf).digest("hex")}`);
      }
    }
  };
  walk(root);
  return { count: out.length, bytes, digest: out.join("\n") };
}

function cleanEnv(extra) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (k.startsWith("CLAUDE") || k.startsWith("PLUGIN") || k.startsWith("BUZZWORDS")) continue;
    env[k] = v;
  }
  return { ...env, ...extra };
}

function hasForbiddenFile(root, names) {
  let found = null;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (names.has(entry.name)) {
        found = path.relative(root, path.join(dir, entry.name));
        return;
      }
      if (entry.isDirectory()) walk(path.join(dir, entry.name));
      if (found) return;
    }
  };
  walk(root);
  return found;
}

fs.rmSync(workDir, { recursive: true, force: true });
fs.mkdirSync(workDir, { recursive: true });

try {
  const releaseDir = path.join(workDir, "release");
  copyTree(pluginDir, releaseDir, new Set([".state"]));
  copyTree(fixturesDir, path.join(releaseDir, "sources"));
  const relCfgPath = path.join(releaseDir, "buzzwords.config.yaml");
  const relCfg = fs.readFileSync(relCfgPath, "utf8");
  if (!relCfg.includes("autoTriggerHarvester: false")) {
    throw new Error("Expected autoTriggerHarvester: false in plugin/buzzwords.config.yaml");
  }
  fs.writeFileSync(relCfgPath, relCfg.replace("autoTriggerHarvester: false", "autoTriggerHarvester: true"), "utf8");

  const ccInstall = path.join(workDir, "Claude Code cache/buzzwords-marketplace/buzzwords/0.5.0");
  const apInstall = path.join(workDir, "Agent Plugins/buzzwords");
  const ccData = path.join(workDir, "cc-data");
  const apData = path.join(workDir, "ap-data");
  const cliData = path.join(workDir, "cli-data");
  copyTree(releaseDir, ccInstall);
  copyTree(releaseDir, apInstall);
  fs.mkdirSync(ccData, { recursive: true });
  fs.mkdirSync(apData, { recursive: true });
  fs.mkdirSync(cliData, { recursive: true });

  const forbidden = new Set(["package.json", "package-lock.json", "npm-shrinkwrap.json", "bun.lock", "node_modules"]);
  for (const [label, inst] of [["claude-code", ccInstall], ["agent-plugins", apInstall]]) {
    const badFile = hasForbiddenFile(inst, forbidden);
    check(`${label} install has no dev/npm files`, badFile === null, badFile ?? "");
    const topDirs = fs.readdirSync(inst);
    const badTop = ["src", "tests", "dist"].filter((d) => topDirs.includes(d));
    check(`${label} install has no src/tests/dist`, badTop.length === 0, badTop.join(", "));
    const stats = hashTree(inst);
    console.log(`INFO ${label} install: ${stats.count} files, ${(stats.bytes / 1024).toFixed(1)} KB`);
  }

  const projectRoot = path.join(workDir, "my project");
  const appDir = path.join(projectRoot, "src/app");
  const overlayDir = path.join(projectRoot, ".buzzwords/sources/backend");
  const outsideDir = path.join(workDir, "outside");
  fs.mkdirSync(path.join(projectRoot, ".git"), { recursive: true });
  fs.mkdirSync(appDir, { recursive: true });
  fs.mkdirSync(overlayDir, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });

  fs.writeFileSync(
    path.join(overlayDir, "idempotency.md"),
    [
      "---",
      "id: BE-90",
      "name: idempotency-key-on-retry",
      "type: entry",
      "kind: rule",
      "priority: always",
      "applicability: mandatory",
      "status: active",
      "domain: backend",
      'aliases: ["idempotency key", "payment retry"]',
      "---",
      "TEAM RULE: send an idempotency key with every payment retry.",
    ].join("\n"),
    "utf8",
  );
  fs.writeFileSync(
    path.join(overlayDir, "cache-override.md"),
    [
      "---",
      "id: BE-01",
      "name: cache-invalidation-on-write",
      "type: entry",
      "kind: rule",
      "priority: always",
      "applicability: mandatory",
      "status: active",
      "domain: backend",
      'aliases: ["stale cache fix", "write invalidation"]',
      "---",
      "TEAM OVERRIDE: use write-through caching on writes.",
    ].join("\n"),
    "utf8",
  );

  for (const [host, inst, dataDir] of [
    ["claude-code", ccInstall, ccData],
    ["agent-plugins-1.1", apInstall, apData],
  ]) {
    const before = hashTree(inst);
    const hooksFile = host === "claude-code" ? path.join(inst, "hooks/hooks.json") : path.join(inst, "hooks.json");
    const hooks = JSON.parse(fs.readFileSync(hooksFile, "utf8"));
    const placeholder = host === "claude-code" ? "${CLAUDE_PLUGIN_ROOT}" : "${PLUGIN_ROOT}";
    const envVar = host === "claude-code" ? "CLAUDE_PLUGIN_DATA" : "PLUGIN_DATA";
    const rootVar = host === "claude-code" ? "CLAUDE_PLUGIN_ROOT" : "PLUGIN_ROOT";
    const env = cleanEnv({ [envVar]: dataDir, [rootVar]: inst });

    const invoke = (ev, payload) => {
      const h = host === "claude-code" ? hooks.hooks[ev][0].hooks[0] : hooks.hooks[ev][0];
      const args = h.args.map((a) => a.replaceAll(placeholder, inst));
      const cwd = host === "claude-code" ? appDir : inst;
      return spawnSync(h.command, args, { cwd, env, input: JSON.stringify(payload), encoding: "utf8", timeout: 15000 });
    };

    const s1 = invoke("SessionStart", { session_id: "A", cwd: appDir });
    check(`${host} SessionStart mentions node count`, s1.status === 0 && /node\(s\)/.test(s1.stdout), s1.stdout.trim().slice(0, 80));

    const pBtn = invoke("UserPromptSubmit", { session_id: "A", cwd: appDir, prompt: "add snappy button press animation" });
    check(`${host} button prompt hits shipped motion domain`, pBtn.status === 0 && pBtn.stdout.includes("motion"), pBtn.stdout.trim().slice(0, 80));

    const pIdemp = invoke("UserPromptSubmit", { session_id: "A", cwd: appDir, prompt: "add an idempotency key to the payment retry api" });
    check(`${host} overlay BE-90 works from subfolder`, pIdemp.status === 0 && pIdemp.stdout.includes("BE-90"), pIdemp.stdout.trim().slice(0, 80));

    const pOver = invoke("UserPromptSubmit", { session_id: "A", cwd: appDir, prompt: "apply the stale cache fix after a write" });
    check(
      `${host} overlay BE-01 overrides shipped rule`,
      pOver.status === 0 && pOver.stdout.includes("TEAM OVERRIDE") && !pOver.stdout.includes("Prevents serving stale reads"),
      pOver.stdout.trim().slice(0, 100),
    );

    const pOut = invoke("UserPromptSubmit", { session_id: "A", cwd: outsideDir, prompt: "add an idempotency key to the payment retry api" });
    check(`${host} outside project does not see BE-90`, pOut.status === 0 && !pOut.stdout.includes("BE-90"));

    const stA1 = invoke("Stop", { session_id: "A", cwd: appDir });
    check(`${host} first Stop in session A returns harvest`, stA1.status === 0 && stA1.stdout.includes("Buzzwords Harvest"));

    const stA2 = invoke("Stop", { session_id: "A", cwd: appDir });
    check(`${host} second Stop in session A is empty`, stA2.status === 0 && stA2.stdout.trim() === "");

    const stB1 = invoke("Stop", { session_id: "B", cwd: appDir });
    check(`${host} first Stop in session B returns harvest`, stB1.status === 0 && stB1.stdout.includes("Buzzwords Harvest"));

    const after = hashTree(inst);
    check(`${host} installed plugin folder is untouched`, before.digest === after.digest);

    const projectsDir = path.join(dataDir, "projects");
    const projectEntries = fs.existsSync(projectsDir)
      ? fs.readdirSync(projectsDir).filter((d) => /^[a-f0-9]{16}$/.test(d))
      : [];
    const hasProjGraph = projectEntries.some((d) => fs.existsSync(path.join(projectsDir, d, "index/graph.json")));
    const harvestCount = projectEntries.reduce((sum, d) => {
      const hDir = path.join(projectsDir, d, "state/once/harvest");
      return sum + (fs.existsSync(hDir) ? fs.readdirSync(hDir).length : 0);
    }, 0);
    const baseGraph = fs.existsSync(path.join(dataDir, "index/graph.json"));
    check(`${host} data dir has isolated project overlay graph and 2 harvest markers`, projectEntries.length >= 1 && hasProjGraph && harvestCount === 2, `base=${baseGraph} proj=${hasProjGraph} markers=${harvestCount}`);
  }

  const cliBefore = hashTree(apInstall);
  const doctor = spawnSync("node", [path.join(apInstall, "bin/buzzwords.mjs"), "doctor", "--project-root", projectRoot, "--json"], {
    cwd: apInstall,
    env: cleanEnv({ BUZZWORDS_DATA: cliData }),
    encoding: "utf8",
    timeout: 15000,
  });
  const docJson = JSON.parse(doctor.stdout);
  const doctorSub = spawnSync("node", [path.join(apInstall, "bin/buzzwords.mjs"), "doctor", "--json"], {
    cwd: appDir,
    env: cleanEnv({ BUZZWORDS_DATA: cliData }),
    encoding: "utf8",
    timeout: 15000,
  });
  const docSubJson = JSON.parse(doctorSub.stdout);
  const cliAfter = hashTree(apInstall);
  check(
    "bundled CLI doctor writes nothing inside plugin and resolves explicit + nested git-worktree scopes",
    doctor.status === 0 &&
      docJson.configPath.startsWith(apInstall) &&
      docJson.sourcesDir.startsWith(apInstall) &&
      docJson.stateDir.startsWith(cliData) &&
      docJson.projectScope?.mode === "explicit" &&
      doctorSub.status === 0 &&
      docSubJson.projectScope?.mode === "git-worktree" &&
      docSubJson.projectScope?.key === docJson.projectScope?.key &&
      cliBefore.digest === cliAfter.digest,
    `explicit=${docJson.projectScope?.mode}/${docJson.projectScope?.key} sub=${docSubJson.projectScope?.mode}/${docSubJson.projectScope?.key}`,
  );

  // CLI vs hook overlay parity (build, match, expand, lint) from outside project cwd via --project-root
  const cliBuild = spawnSync("node", [path.join(apInstall, "bin/buzzwords.mjs"), "build", "--project-root", projectRoot, "--json"], {
    cwd: apInstall,
    env: cleanEnv({ BUZZWORDS_DATA: cliData }),
    encoding: "utf8",
    timeout: 15000,
  });
  const cliMatch = spawnSync("node", [path.join(apInstall, "bin/buzzwords.mjs"), "match", "--project-root", projectRoot, "idempotency key payment retry"], {
    cwd: apInstall,
    env: cleanEnv({ BUZZWORDS_DATA: cliData }),
    encoding: "utf8",
    timeout: 15000,
  });
  const cliExpand = spawnSync("node", [path.join(apInstall, "bin/buzzwords.mjs"), "expand", "--project-root", projectRoot, "BE-01"], {
    cwd: apInstall,
    env: cleanEnv({ BUZZWORDS_DATA: cliData }),
    encoding: "utf8",
    timeout: 15000,
  });
  const cliLint = spawnSync("node", [path.join(apInstall, "bin/buzzwords.mjs"), "lint", "--project-root", projectRoot], {
    cwd: apInstall,
    env: cleanEnv({ BUZZWORDS_DATA: cliData }),
    encoding: "utf8",
    timeout: 15000,
  });
  check(
    "CLI build/match/expand/lint share overlay parity with hooks",
    cliBuild.status === 0 &&
      cliMatch.status === 0 && cliMatch.stdout.includes("BE-90") &&
      cliExpand.status === 0 && cliExpand.stdout.includes("TEAM OVERRIDE") && cliExpand.stdout.includes("Layer: project") &&
      cliLint.status === 0,
    `build=${cliBuild.status} match=${cliMatch.status}/${cliMatch.stdout.includes("BE-90")} expand=${cliExpand.status}/${cliExpand.stdout.includes("TEAM OVERRIDE")}/${cliExpand.stdout.includes("Layer: project")} lint=${cliLint.status}`,
  );

  // Simulated Antigravity IDE install check
  const agyRelease = path.join(workDir, "Antigravity Plugins/buzzwords");
  const agyData = path.join(workDir, "agy-data");
  copyTree(path.join(repoRoot, "plugin-antigravity"), agyRelease);
  copyTree(fixturesDir, path.join(agyRelease, "sources"));
  fs.mkdirSync(agyData, { recursive: true });
  const agyBefore = hashTree(agyRelease);
  const agyHooks = JSON.parse(fs.readFileSync(path.join(agyRelease, "hooks.json"), "utf8"));
  const agyCmdParts = agyHooks.buzzwords.PreInvocation[0].command.split(" ");
  const agyTurn0 = spawnSync(agyCmdParts[0], agyCmdParts.slice(1), {
    cwd: agyRelease,
    env: cleanEnv({ PLUGIN_DATA: agyData }),
    input: JSON.stringify({ conversationId: "agy-1", workspacePaths: [projectRoot], cwd: appDir, lastUserInput: "add an idempotency key to the payment retry api", invocationNum: 0 }),
    encoding: "utf8",
    timeout: 15000,
  });
  const agyTurn1 = spawnSync(agyCmdParts[0], agyCmdParts.slice(1), {
    cwd: agyRelease,
    env: cleanEnv({ PLUGIN_DATA: agyData }),
    input: JSON.stringify({ conversationId: "agy-1", workspacePaths: [projectRoot], cwd: appDir, lastUserInput: "add an idempotency key to the payment retry api", invocationNum: 1 }),
    encoding: "utf8",
    timeout: 15000,
  });
  const agyAfter = hashTree(agyRelease);
  check(
    "antigravity install sees BE-90 on invocationNum=0, debounces invocationNum=1, and writes nothing inside plugin",
    agyTurn0.status === 0 && agyTurn0.stdout.includes("BE-90") && agyTurn0.stdout.includes("injectSteps") &&
      agyTurn1.status === 0 && agyTurn1.stdout.trim() === "" &&
      agyBefore.digest === agyAfter.digest,
  );

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} FAILURE(S)`);
  if (failures > 0) process.exitCode = 1;
} finally {
  fs.rmSync(workDir, { recursive: true, force: true });
}
