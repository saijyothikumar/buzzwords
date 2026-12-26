import crypto from "node:crypto";
import path from "node:path";
import { PACK_LIMITS, isSafePackRelPath } from "../schemas/pack.js";

const DEFAULT_ALLOWED_INITIAL_HOSTS = new Set(["huggingface.co"]);
const ALLOWED_REDIRECT_HOST_PATTERNS = [
  /^huggingface\.co$/i,
  /^cdn-lfs(?:-[a-z0-9-]+)?\.hf\.co$/i,
  /^cas-bridge\.xethub\.hf\.co$/i,
  /\.hf\.co$/i,
  /\.cloudfront\.net$/i,
  /^s3(?:[.-][a-z0-9-]+)*\.amazonaws\.com$/i,
];

export function sha256Hex(input: Buffer | string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h === "::1" || h === "::" || h.endsWith(".local")) return true;
  if (h.startsWith("::ffff:")) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^0\./.test(h) || /^fc/i.test(h) || /^fd/i.test(h) || /^fe80:/i.test(h)) return true;
  return false;
}

export function validatePackUrl(
  rawUrl: string,
  opts: { isRedirect?: boolean; extraAllowedHosts?: string[] } = {},
): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid pack URL: ${rawUrl}`);
  }
  if (url.protocol !== "https:") {
    throw new Error(`Disallowed URL protocol "${url.protocol}" (HTTPS required)`);
  }
  if (url.username || url.password) {
    throw new Error("Embedded URL credentials are not allowed");
  }
  const host = url.hostname.toLowerCase();
  if (isPrivateOrLoopbackHost(host)) {
    throw new Error(`Disallowed private/loopback host: ${host}`);
  }
  const extra = new Set((opts.extraAllowedHosts ?? []).map((h) => h.toLowerCase()));
  if (extra.has(host)) return url;
  if (DEFAULT_ALLOWED_INITIAL_HOSTS.has(host)) return url;
  if (opts.isRedirect && ALLOWED_REDIRECT_HOST_PATTERNS.some((re) => re.test(host))) {
    return url;
  }
  throw new Error(`Host "${host}" is not in the pack registry allowlist`);
}

/**
 * Safely resolve a pack-internal relative path inside a target root directory.
 * Throws if path escapes targetDir or uses a disallowed extension.
 */
export function resolveSafePackPath(targetDir: string, relPath: string): string {
  if (!isSafePackRelPath(relPath)) {
    throw new Error(`Unsafe pack relative path rejected: "${relPath}"`);
  }
  const rootAbs = path.resolve(targetDir);
  const fullAbs = path.resolve(rootAbs, ...relPath.split("/"));
  const prefix = rootAbs.endsWith(path.sep) ? rootAbs : rootAbs + path.sep;
  if (!fullAbs.startsWith(prefix)) {
    throw new Error(`Path traversal escaped target directory: "${relPath}"`);
  }
  return fullAbs;
}

export function verifySha256(buf: Buffer | string, expectedSha256: string, label: string): void {
  const actual = sha256Hex(buf);
  if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new Error(`SHA-256 mismatch for ${label}: expected ${expectedSha256}, got ${actual}`);
  }
}

export interface SafeFetchOptions {
  maxBytes?: number;
  timeoutMs?: number;
  extraAllowedHosts?: string[];
  fetchImpl?: typeof fetch;
  authToken?: string;
}

/**
 * HTTPS-only fetch with redirect host validation, cross-origin auth stripping, timeout, and strict byte cap.
 */
export async function fetchVerifiedBytes(
  initialUrl: string,
  opts: SafeFetchOptions = {},
): Promise<Buffer> {
  const maxBytes = opts.maxBytes ?? PACK_LIMITS.maxBundleBytes;
  const timeoutMs = opts.timeoutMs ?? PACK_LIMITS.fetchTimeoutMs;
  const fetchImpl = opts.fetchImpl ?? fetch;

  let currentUrl = validatePackUrl(initialUrl, { extraAllowedHosts: opts.extraAllowedHosts });
  const initialOrigin = currentUrl.origin;

  for (let hop = 0; hop <= PACK_LIMITS.maxRedirects; hop++) {
    const headers: Record<string, string> = { "User-Agent": "buzzwords-pack-cli/0.5.1" };
    // Never forward auth token across cross-origin CDN redirects
    if (opts.authToken && currentUrl.origin === initialOrigin) {
      headers.Authorization = `Bearer ${opts.authToken}`;
    }
    const resp = await fetchImpl(currentUrl.toString(), {
      method: "GET",
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (resp.status >= 300 && resp.status < 400) {
      await resp.body?.cancel().catch(() => {});
      const loc = resp.headers.get("location");
      if (!loc) throw new Error(`Redirect HTTP ${resp.status} missing Location header`);
      if (hop === PACK_LIMITS.maxRedirects) throw new Error("Too many redirects while fetching pack");
      const nextRaw = new URL(loc, currentUrl).toString();
      currentUrl = validatePackUrl(nextRaw, {
        isRedirect: true,
        extraAllowedHosts: opts.extraAllowedHosts,
      });
      continue;
    }

    if (!resp.ok) {
      await resp.body?.cancel().catch(() => {});
      throw new Error(`HTTP ${resp.status} fetching ${currentUrl.pathname}`);
    }

    const clHeader = resp.headers.get("content-length");
    if (clHeader && Number(clHeader) > maxBytes) {
      await resp.body?.cancel().catch(() => {});
      throw new Error(`Payload exceeds max size (${clHeader} > ${maxBytes} bytes)`);
    }

    if (!resp.body) {
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.byteLength > maxBytes) {
        throw new Error(`Payload exceeds max size (${buf.byteLength} > ${maxBytes} bytes)`);
      }
      return buf;
    }

    const reader = resp.body.getReader();
    const chunks: Buffer[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error(`Payload exceeds max size (${total} > ${maxBytes} bytes)`);
        }
        chunks.push(Buffer.from(value));
      }
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks);
  }
  throw new Error("Exhausted redirect loop");
}
