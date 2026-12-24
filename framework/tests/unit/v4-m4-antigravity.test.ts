import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runHook } from "../../src/hosts/run-hook.js";
import { encodeHookResult, isHookEvent, isHostId, parseHookInput } from "../../src/hosts/wire.js";
import { BuzzwordsConfigSchema, type ResolvedBuzzwordsConfig } from "../../src/schemas/config.js";

const FIXTURE_SOURCES = path.resolve("tests/fixtures/sources");
const tempDirs: string[] = [];
function makeTmp(prefix = "bw-m4-agy-"): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("v0.4.0 Milestone 4 Antigravity IDE host wire", () => {
  it("recognizes antigravity host and PreInvocation event", () => {
    expect(isHostId("antigravity")).toBe(true);
    expect(isHookEvent("PreInvocation")).toBe(true);
  });

  it("parses camelCase Antigravity stdin payloads cleanly", () => {
    const parsed = parseHookInput(
      "PreInvocation",
      {
        conversationId: "conv-123",
        workspacePaths: ["/repo/app"],
        lastUserInput: "add button press animation",
        invocationNum: 0,
        cwd: "/repo/app/src",
        continuationActive: false,
      },
      "antigravity",
    );
    expect(parsed.sessionId).toBe("conv-123");
    expect(parsed.prompt).toBe("add button press animation");
    expect(parsed.cwd).toBe("/repo/app/src");
    expect(parsed.workspaceRoot).toBe("/repo/app");
    expect(parsed.invocationNum).toBe(0);
  });

  it("encodes strict protojson outputs without additionalContext/additional_context keys", () => {
    const start = JSON.parse(
      encodeHookResult("antigravity", "SessionStart", { kind: "context", text: "Ready" }),
    );
    expect(start).toEqual({ injectSteps: [{ systemMessage: { systemMessage: "Ready" } }] });

    const pre = JSON.parse(
      encodeHookResult("antigravity", "PreInvocation", { kind: "context", text: "Checklist" }),
    );
    expect(pre).toEqual({
      injectSteps: [{ systemMessage: { systemMessage: "Checklist" } }],
      terminationBehavior: "",
    });
    expect("additionalContext" in pre).toBe(false);
    expect("additional_context" in pre).toBe(false);

    const stop = JSON.parse(
      encodeHookResult("antigravity", "Stop", { kind: "continue", reason: "Harvest" }),
    );
    expect(stop).toEqual({ decision: "continue", reason: "Harvest" });
  });

  it("debounces PreInvocation so only invocationNum === 0 injects checklist context", async () => {
    const tmp = makeTmp();
    const dataDir = path.join(tmp, "data");
    const proj = path.join(tmp, "proj");
    fs.mkdirSync(path.join(proj, ".git"), { recursive: true });
    const parsedCfg = BuzzwordsConfigSchema.parse({ configVersion: 1 });
    const cfg: ResolvedBuzzwordsConfig = {
      ...parsedCfg,
      configPath: path.join(tmp, "buzzwords.config.yaml"),
      baseDir: tmp,
      resolvedPaths: {
        sourcesDir: FIXTURE_SOURCES,
        indexDir: path.join(tmp, "index"),
        stateDir: path.join(tmp, "state"),
        parkingDir: path.join(tmp, "state", "parking"),
        telemetryFile: path.join(tmp, "state", "telemetry.jsonl"),
      },
    };

    const turn0 = await runHook(
      "antigravity",
      "PreInvocation",
      JSON.stringify({
        conversationId: "c1",
        workspacePaths: [proj],
        cwd: proj,
        lastUserInput: "add button press animation",
        invocationNum: 0,
      }),
      cfg,
      { PLUGIN_DATA: dataDir },
    );
    expect(turn0).toContain("injectSteps");
    expect(turn0).toContain("BT-0");

    const turn1 = await runHook(
      "antigravity",
      "PreInvocation",
      JSON.stringify({
        conversationId: "c1",
        workspacePaths: [proj],
        cwd: proj,
        lastUserInput: "add button press animation",
        invocationNum: 1,
      }),
      cfg,
      { PLUGIN_DATA: dataDir },
    );
    expect(turn1).toBe("");
  });
});
