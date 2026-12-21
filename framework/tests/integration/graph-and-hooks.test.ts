import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { compileGraph } from "../../src/graph/compiler.js";
import { handleHookEvent } from "../../src/hooks/handlers.js";
import { matchQuery } from "../../src/matcher/matcher.js";
import { BuzzwordsConfigSchema } from "../../src/schemas/config.js";
import { ProbeSuiteSchema } from "../../src/schemas/hooks.js";

const FIXTURE_SOURCES = path.resolve("tests/fixtures/sources");
const PROBE_FILE = path.resolve("tests/probes/sample-probes.yaml");

function withTempDir(fn: (dir: string) => void | Promise<void>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bw-int-"));
  const finish = () => fs.rmSync(dir, { recursive: true, force: true });
  try {
    const res = fn(dir);
    if (res && typeof (res as Promise<void>).then === "function") {
      return (res as Promise<void>).finally(finish);
    }
    finish();
  } catch (err) {
    finish();
    throw err;
  }
}

describe("compiled graph index & matcher integration", () => {
  it("compiles mixed-format fixtures, resolves edges, skips unchanged rebuild, and flags parked nodes", () => {
    withTempDir((tmp) => {
      const indexDir = path.join(tmp, "index");
      const first = compileGraph({ sourcesDir: FIXTURE_SOURCES, indexDir });
      expect(first.skipped).toBe(false);
      expect(first.graph.meta.stats.domains).toBeGreaterThanOrEqual(4);
      expect(first.graph.meta.stats.parked).toBe(1);
      expect(first.graph.edges.some((e) => e.type === "conflicts")).toBe(true);
      expect(first.graph.edges.some((e) => e.type === "minimum-of")).toBe(true);
      // validate-on-change has no direct related link to decision node, so diagnostic flags it
      expect(
        first.graph.diagnostics.some(
          (d) => d.code === "UNRESOLVED_CONFLICT" && d.uid === "backend:FV-02",
        ),
      ).toBe(true);

      const second = compileGraph({ sourcesDir: FIXTURE_SOURCES, indexDir });
      expect(second.skipped).toBe(true);
    });
  });

  it("handles missing sourcesDir gracefully with empty graph", () => {
    withTempDir((tmp) => {
      const res = compileGraph({
        sourcesDir: path.join(tmp, "does-not-exist"),
        indexDir: path.join(tmp, "index"),
      });
      expect(res.graph.nodes).toHaveLength(0);
      expect(res.graph.diagnostics.some((d) => d.code === "NO_SOURCES_DIR")).toBe(true);
    });
  });

  it("passes declarative routing probes including dormancy and parked isolation", () => {
    withTempDir((tmp) => {
      const { graph } = compileGraph({
        sourcesDir: FIXTURE_SOURCES,
        indexDir: path.join(tmp, "index"),
      });
      const suite = ProbeSuiteSchema.parse(parseYaml(fs.readFileSync(PROBE_FILE, "utf8")));
      for (const tc of suite.cases) {
        const res = matchQuery(graph, tc.prompt, { excludeDomains: tc.excludeDomains });
        const ids = res.matches.map((m) => m.node.id ?? m.node.slug);
        for (const inc of tc.expectInclude) expect(ids, tc.name).toContain(inc);
        for (const exc of tc.expectExclude) expect(ids, tc.name).not.toContain(exc);
        if (tc.expectDomains) {
          for (const dom of tc.expectDomains) {
            expect(res.coveredDomains, tc.name).toContain(dom);
          }
        }
        if (tc.expectDormant !== undefined) {
          expect(res.dormant, tc.name).toBe(tc.expectDormant);
        }
      }
    });
  });

  it("handles all 5 hook events and writes telemetry on UserPromptSubmit", async () => {
    await withTempDir(async (tmp) => {
      const parsed = BuzzwordsConfigSchema.parse({
        configVersion: 1,
        review: { autoTriggerHarvester: true, autoTriggerReviewerAgent: true, approvalMode: "mandatory" },
      });
      const cfg = {
        ...parsed,
        configPath: path.join(tmp, "buzzwords.config.yaml"),
        baseDir: tmp,
        resolvedPaths: {
          sourcesDir: FIXTURE_SOURCES,
          indexDir: path.join(tmp, "index"),
          stateDir: path.join(tmp, ".state"),
          parkingDir: path.join(tmp, ".state/parking"),
          telemetryFile: path.join(tmp, ".state/telemetry.jsonl"),
          activeChecklistFile: path.join(tmp, ".state/active-checklist.json"),
        },
      };

      const startOut = await handleHookEvent({ event: "SessionStart", sessionId: "s1", cwd: tmp, raw: {} }, cfg);
      expect(startOut.additionalContext).toContain("Buzzwords engine v0.1.0 ready");

      const promptOut = await handleHookEvent(
        { event: "UserPromptSubmit", sessionId: "s1", cwd: tmp, prompt: "Add button press animation", raw: {} },
        cfg,
      );
      expect(promptOut.additionalContext).toContain("BT-01");
      expect(fs.existsSync(cfg.resolvedPaths.telemetryFile)).toBe(true);
      expect(fs.existsSync(cfg.resolvedPaths.activeChecklistFile)).toBe(true);

      expect(await handleHookEvent({ event: "PreToolUse", sessionId: "s1", cwd: tmp, raw: {} }, cfg)).toEqual({});
      expect(await handleHookEvent({ event: "PostToolUse", sessionId: "s1", cwd: tmp, raw: {} }, cfg)).toEqual({});

      const stopOut = await handleHookEvent({ event: "Stop", sessionId: "s1", cwd: tmp, raw: {} }, cfg);
      expect(stopOut.additionalContext).toContain("Buzzwords Harvest");
      expect(stopOut.additionalContext).toContain("explicit human approval");
    });
  });
});
