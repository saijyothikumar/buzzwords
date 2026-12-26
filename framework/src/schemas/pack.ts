import { z } from "zod";

export const PACK_SCHEMA_VERSION = "1.0.0";
export const PACK_ID_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
export const SEMVER_RE = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;
export const SHA40_RE = /^[0-9a-f]{40}$/;
export const SHA256_RE = /^[0-9a-f]{64}$/;
export const ALLOWED_PACK_EXT = new Set([".md", ".yaml", ".yml"]);
export const WINDOWS_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export const PACK_LIMITS = {
  maxEntryBytes: 1_000_000, // 1 MB per virtual file
  maxBundleBytes: 15_000_000, // 15 MB per bundle.json
  maxEntries: 500,
  fetchTimeoutMs: 15_000,
  maxRedirects: 5,
} as const;

export function isSafePackRelPath(relPath: string): boolean {
  if (!relPath || relPath.length > 200) return false;
  if (relPath.includes("\\") || relPath.includes("\0") || relPath.includes(":")) return false;
  if (relPath.startsWith("/") || relPath.endsWith("/")) return false;
  const parts = relPath.split("/");
  for (const part of parts) {
    if (!part || part === "." || part === ".." || part.startsWith(".")) return false;
    if (WINDOWS_RESERVED_RE.test(part)) return false;
    if (!/^[a-zA-Z0-9._-]+$/.test(part)) return false;
  }
  const last = parts[parts.length - 1]!;
  const dotIdx = last.lastIndexOf(".");
  if (dotIdx <= 0) return false;
  const ext = last.slice(dotIdx).toLowerCase();
  return ALLOWED_PACK_EXT.has(ext);
}

export const SafePackRelPathSchema = z
  .string()
  .refine(isSafePackRelPath, "Unsafe pack file path or disallowed extension (allowed: .md, .yaml, .yml)");

export const PackAttributionSchema = z.object({
  sourceId: z.string().min(1).max(64).optional(),
  repo: z.string().min(1).max(200),
  commitSha: z.string().regex(SHA40_RE).optional(),
  license: z.string().min(1).max(120),
  url: z.string().url().optional(),
});

export const PackManifestSchema = z.object({
  schemaVersion: z.literal(PACK_SCHEMA_VERSION),
  id: z.string().regex(PACK_ID_RE),
  version: z.string().regex(SEMVER_RE),
  title: z.string().min(1).max(120),
  description: z.string().min(1).max(400),
  engineSchemaVersion: z.string().min(1),
  minEngineVersion: z.string().regex(SEMVER_RE).default("0.5.0"),
  license: z.string().min(1).max(120),
  shareAlike: z.boolean().default(false),
  domains: z.array(z.string().min(1)).default([]),
  entryCount: z.number().int().min(0).max(PACK_LIMITS.maxEntries),
  bundleFile: z.literal("bundle.json").default("bundle.json"),
  bundleBytes: z.number().int().min(1).max(PACK_LIMITS.maxBundleBytes),
  bundleSha256: z.string().regex(SHA256_RE),
  attributions: z.array(PackAttributionSchema).default([]),
  includes: z.array(z.string().regex(PACK_ID_RE)).default([]),
  publishedAt: z.string().min(1),
});

export type PackManifest = z.infer<typeof PackManifestSchema>;

export const PackBundleFileSchema = z.object({
  relPath: SafePackRelPathSchema,
  content: z.string().refine(
    (c) => Buffer.byteLength(c, "utf8") <= PACK_LIMITS.maxEntryBytes,
    `Entry exceeds max ${PACK_LIMITS.maxEntryBytes} bytes`,
  ),
  sha256: z.string().regex(SHA256_RE),
});

export const PackBundleSchema = z.object({
  schemaVersion: z.literal(PACK_SCHEMA_VERSION),
  packId: z.string().regex(PACK_ID_RE),
  version: z.string().regex(SEMVER_RE),
  files: z.array(PackBundleFileSchema).min(1).max(PACK_LIMITS.maxEntries),
});

export type PackBundle = z.infer<typeof PackBundleSchema>;

export const PackCatalogEntrySchema = z.object({
  id: z.string().regex(PACK_ID_RE),
  version: z.string().regex(SEMVER_RE),
  title: z.string().min(1).max(120),
  description: z.string().min(1).max(400),
  license: z.string().min(1).max(120),
  shareAlike: z.boolean().default(false),
  entryCount: z.number().int().min(0),
  domains: z.array(z.string().min(1)).default([]),
  includes: z.array(z.string().regex(PACK_ID_RE)).default([]),
  manifestPath: z.string().min(1).max(200).optional(),
  commitSha: z.string().regex(SHA40_RE).optional(),
});

export const PackCatalogSchema = z.object({
  schemaVersion: z.literal(PACK_SCHEMA_VERSION),
  repo: z.string().min(1).max(200),
  updatedAt: z.string().min(1),
  packs: z.array(PackCatalogEntrySchema),
});

export type PackCatalog = z.infer<typeof PackCatalogSchema>;
export type PackCatalogEntry = z.infer<typeof PackCatalogEntrySchema>;

export const ActivePacksSchema = z.record(z.string().regex(PACK_ID_RE), z.string().regex(SEMVER_RE));

export const PackLockEntrySchema = z.object({
  id: z.string().regex(PACK_ID_RE),
  version: z.string().regex(SEMVER_RE),
  repo: z.string().min(1).max(200),
  commitSha: z.string().regex(SHA40_RE),
  manifestSha256: z.string().regex(SHA256_RE),
  bundleSha256: z.string().regex(SHA256_RE),
  license: z.string().min(1).max(120),
  installedAt: z.string().min(1),
  previousVersion: z.string().regex(SEMVER_RE).optional(),
});

export const PacksLockFileSchema = z.object({
  schemaVersion: z.literal(PACK_SCHEMA_VERSION),
  packs: z.record(z.string().regex(PACK_ID_RE), PackLockEntrySchema).default({}),
});

export type PackLockEntry = z.infer<typeof PackLockEntrySchema>;
export type PacksLockFile = z.infer<typeof PacksLockFileSchema>;
