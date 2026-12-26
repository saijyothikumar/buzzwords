import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  fetchVerifiedBytes,
  resolveSafePackPath,
  sha256Hex,
  validatePackUrl,
  verifySha256,
} from "../../src/packs/security.js";
import { isSafePackRelPath, PackBundleSchema, PackManifestSchema } from "../../src/schemas/pack.js";

describe("v0.5 HF packs schemas & security controls", () => {
  it("accepts safe declarative paths and rejects traversal, scripts, dotfiles, and reserved names", () => {
    expect(isSafePackRelPath("domain.yaml")).toBe(true);
    expect(isSafePackRelPath("api/api-01-keyset.md")).toBe(true);
    expect(isSafePackRelPath("sub/config.yml")).toBe(true);

    for (const bad of [
      "../escape.md",
      "sub/../../escape.md",
      "/abs/path.md",
      "C:/win/rule.md",
      "sub\\win.md",
      ".hidden/rule.md",
      "scripts/install.sh",
      "bin/run.mjs",
      "evil.js",
      "tool.ps1",
      "CON.md",
      "nul.yaml",
      "dir./rule.md",
      "dir /rule.md",
      "api/rule..md",
    ]) {
      expect(isSafePackRelPath(bad), `expected reject for ${bad}`).toBe(false);
    }
    expect(isSafePackRelPath("dir./a.md")).toBe(false);

    const tmp = path.join(os.tmpdir(), "bw-pack-root");
    expect(() => resolveSafePackPath(tmp, "../escape.md")).toThrow();
    expect(resolveSafePackPath(tmp, "api/rule.md")).toBe(path.join(tmp, "api", "rule.md"));
  });

  it("enforces HTTPS-only, host allowlist, and blocks private/loopback SSRF", () => {
    expect(validatePackUrl("https://huggingface.co/datasets/SaiSurla/buzzwords-packs/resolve/abc/catalog.json").hostname).toBe("huggingface.co");
    expect(validatePackUrl("https://cas-bridge.xethub.hf.co/blob/123", { isRedirect: true }).hostname).toBe("cas-bridge.xethub.hf.co");
    expect(() => validatePackUrl("https://cas-bridge.xethub.hf.co/blob/123", { isRedirect: false })).toThrow();
    expect(() => validatePackUrl("http://huggingface.co/datasets/a/b")).toThrow();
    expect(() => validatePackUrl("https://127.0.0.1/secret")).toThrow();
    expect(() => validatePackUrl("https://169.254.169.254/latest/meta-data")).toThrow();
    expect(() => validatePackUrl("https://[::ffff:127.0.0.1]/secret")).toThrow();
    expect(() => validatePackUrl("https://[::]/secret")).toThrow();
    expect(() => validatePackUrl("https://evil.example.com/pack.json")).toThrow();
    expect(() => validatePackUrl("https://user:pass@huggingface.co/datasets/a/b")).toThrow();
  });

  it("strips Authorization headers on cross-origin HF CDN redirects and enforces byte caps", async () => {
    const seenAuth: Array<string | null> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const hdrs = new Headers(init?.headers);
      seenAuth.push(hdrs.get("authorization"));
      if (url.startsWith("https://huggingface.co/")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://cdn-lfs-us-1.hf.co/object/abc" },
        });
      }
      return new Response("hello-pack", { status: 200 });
    };

    const data = await fetchVerifiedBytes(
      "https://huggingface.co/datasets/SaiSurla/buzzwords-packs/resolve/0123456789abcdef0123456789abcdef01234567/bundle.json",
      { fetchImpl: mockFetch, authToken: "hf_secret", maxBytes: 1024 },
    );
    expect(data.toString("utf8")).toBe("hello-pack");
    expect(seenAuth).toEqual(["Bearer hf_secret", null]);

    await expect(
      fetchVerifiedBytes("https://huggingface.co/datasets/a/b/resolve/0123/big.json", {
        fetchImpl: async () => new Response("x".repeat(200), { status: 200 }),
        maxBytes: 50,
      }),
    ).rejects.toThrow(/exceeds max size/i);
  });

  it("validates SHA-256 integrity and manifest/bundle schemas strictly", () => {
    const content = "---\nid: API-01\n---\nrule";
    const hash = sha256Hex(content);
    expect(() => verifySha256(content, hash, "test")).not.toThrow();
    expect(() => verifySha256(content + "!", hash, "test")).toThrow(/SHA-256 mismatch/);

    const bundle = PackBundleSchema.parse({
      schemaVersion: "1.0.0",
      packId: "api",
      version: "0.1.0",
      files: [{ relPath: "api/api-01.md", content, sha256: hash }],
    });
    expect(bundle.files).toHaveLength(1);

    const manifest = PackManifestSchema.parse({
      schemaVersion: "1.0.0",
      id: "api",
      version: "0.1.0",
      title: "API Pack",
      description: "REST and pagination rules",
      engineSchemaVersion: "1.0.0",
      minEngineVersion: "0.5.0",
      license: "MIT",
      entryCount: 1,
      bundleBytes: 120,
      bundleSha256: hash,
      publishedAt: "2026-12-25T00:00:00Z",
    });
    expect(manifest.id).toBe("api");

    expect(() =>
      PackBundleSchema.parse({
        schemaVersion: "1.0.0",
        packId: "api",
        version: "0.1.0",
        files: [
          { relPath: "api/rule.md", content, sha256: hash },
          { relPath: "api/Rule.md", content, sha256: hash },
        ],
      }),
    ).toThrow(/duplicate|collision/i);
  });
});
