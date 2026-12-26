import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { scoreEntriesWithDecisionDetailed } from "../../src/decision/gemini-decision.js";
import { checkPrivacy } from "../../src/harvester/harvester.js";
import { HarvestCandidateSchema } from "../../src/schemas/hooks.js";

function makeCandidate(summary: string, sourceUrl?: string) {
  return HarvestCandidateSchema.parse({
    name: "sample-rule",
    slug: "sample-rule",
    domain: "security",
    summary,
    rationale: "Keep secrets and machine paths out of shared knowledge.",
    aliases: [],
    tags: [],
    generalizable: true,
    ...(sourceUrl ? { sourceUrl } : {}),
  });
}

describe("v0.5.1 M1 hardening: privacy leaks & decision redirects", () => {
  it("flags bearer tokens, PEM headers, credential DB URIs, URL userinfo, and private POSIX paths", () => {
    const pemHeader = "-----" + "BEGIN RSA PRIVATE KEY" + "-----";
    const cases: Array<[string, ReturnType<typeof makeCandidate>]> = [
      ["bearer", makeCandidate("Header: Bearer abcdef1234567890xyz")],
      ["pem", makeCandidate(`Leak ${pemHeader} inside note`)],
      ["db-uri", makeCandidate("Connect via postgres://admin:s3cr3tpass@db.internal:5432/app")],
      ["url-userinfo", makeCandidate("Check https://alice:pw123@example.org/hook")],
      ["srv-path", makeCandidate("Edit /srv/private-project/config.yaml directly")],
      ["google-key", makeCandidate("Use " + "AIza" + "SyFakeKey1234567890abcdef")],
      ["hf-token", makeCandidate("Token " + "hf_" + "1234567890abcdefghij1234")],
      ["win-fwd-path", makeCandidate("Check C:/Users/alice/private/config.yaml")],
      ["redis-pw-only", makeCandidate("Use redis://:s3cr3tpass@cache.internal:6379")],
      ["ipv6-loopback", makeCandidate("Hit http://[::1]:3000/admin")],
    ];
    for (const [label, cand] of cases) {
      const res = checkPrivacy(cand);
      expect(res.passed, `expected privacy rejection for ${label}`).toBe(false);
      expect(res.reasons.length).toBeGreaterThan(0);
    }

    expect(checkPrivacy(makeCandidate("Validate redirect origins against an allowlist.")).passed).toBe(true);
    expect(checkPrivacy(makeCandidate("Check /etc/nginx/nginx.conf when tuning keepalive.")).passed).toBe(true);
    expect(checkPrivacy(makeCandidate("Set secret: process.env.JWT_SECRET instead of hardcoding.")).passed).toBe(true);
  });

  it("sets redirect: error on Gemini decision fetch calls so API keys never follow redirects", async () => {
    let seenRedirect: string | undefined;
    const mockFetch: typeof fetch = async (_input, init) => {
      seenRedirect = init?.redirect;
      return new Response(JSON.stringify({ answers: {} }), { status: 200 });
    };
    const res = await scoreEntriesWithDecisionDetailed(
      {
        enabled: true,
        model: "gemini-2.5-flash",
        apiBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
        apiKeyEnvVar: "TEST_GEMINI_KEY",
        confidenceThreshold: 0.6,
        timeoutMs: 2000,
        maxRouteCandidates: 10,
        rerankPoolSize: 10,
        useFor: { routing: true, reranking: false, generalizability: false },
      },
      "auth redirect bug",
      [
        {
          uid: "security:SEC-01",
          id: "SEC-01",
          slug: "sec-01",
          name: "redirect-safety",
          domain: "security",
          type: "entry",
          kind: "rule",
          priority: "always",
          status: "active",
          summary: "Block unsafe redirects",
          tags: [],
          aliases: [],
          filePath: "security/sec-01.md",
          facets: {},
        } as never,
      ],
      mockFetch,
      { TEST_GEMINI_KEY: "dummy-test-value" },
    );
    expect(seenRedirect).toBe("error");
    expect(res.meta.status).toBe("invoked");
  });

  it("refuses unsafe export-hf-pack.mjs output paths and normalizes CRLF in check-eval-drift hashing", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bw-m1-edge-"));
    try {
      const srcDir = path.join(tmp, "src");
      fs.mkdirSync(path.join(srcDir, "api"), { recursive: true });
      fs.writeFileSync(path.join(srcDir, "api", "rule.md"), "---\nid: A-1\n---\nhi\n", "utf8");
      const insideOut = path.join(srcDir, "nested-out");
      const exportScript = path.resolve("scripts/export-hf-pack.mjs");
      const expRes = spawnSync(
        process.execPath,
        [exportScript, `--src=${srcDir}`, `--out=${insideOut}`, "--version=0.1.0"],
        { encoding: "utf8", timeout: 10000 },
      );
      expect(expRes.status).not.toBe(0);
      expect(expRes.stderr).toMatch(/unsafe export output path/i);

      const nonExportOut = path.join(tmp, "keep-me");
      fs.mkdirSync(nonExportOut, { recursive: true });
      fs.writeFileSync(path.join(nonExportOut, "notes.txt"), "do not delete", "utf8");
      const guardRes = spawnSync(
        process.execPath,
        [exportScript, `--src=${srcDir}`, `--out=${nonExportOut}`, "--version=0.1.0"],
        { encoding: "utf8", timeout: 10000 },
      );
      expect(guardRes.status).not.toBe(0);
      expect(fs.existsSync(path.join(nonExportOut, "notes.txt"))).toBe(true);

      // Verify invalid --version rejected
      const badVerRes = spawnSync(
        process.execPath,
        [exportScript, `--src=${srcDir}`, `--out=${path.join(tmp, "clean-out")}`, "--version=v0.1.0"],
        { encoding: "utf8", timeout: 10000 },
      );
      expect(badVerRes.status).not.toBe(0);

      // Verify check-eval-drift.mjs source uses CRLF-normalized hashing and code-unit sort
      const driftSrc = fs.readFileSync(path.resolve("scripts/checks/check-eval-drift.mjs"), "utf8");
      expect(driftSrc).toContain('replace(/\\r\\n/g, "\\n")');
      expect(driftSrc).toContain("codeUnitCompare");
      expect(driftSrc).not.toContain("localeCompare");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
