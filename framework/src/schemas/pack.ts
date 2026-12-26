import { z } from "zod";

export const PACK_SCHEMA_VERSION = "1.0.0";
export const PACK_ID_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
export const PACK_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
export const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*)?$/;
export const SHA40_RE = /^[0-9a-f]{40}$/;
export const SHA256_RE = /^[0-9a-f]{64}$/;
export const ALLOWED_PACK_EXT = new Set([".md", ".yaml", ".yml"]);
export const WINDOWS_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export function isValidPackId(id: string): boolean {
  return PACK_ID_RE.test(id) && !WINDOWS_RESERVED_RE.test(id);
}

export function isSafeManifestRelPath(relPath: string): boolean {
  if (!relPath || relPath.length > 200) return false;
  if (relPath.includes("\\") || relPath.includes("\0") || relPath.includes(":") || relPath.includes("?") || relPath.includes("#")) return false;
  if (relPath.startsWith("/") || relPath.endsWith("/")) return false;
  const parts = relPath.split("/");
  for (const part of parts) {
    if (!part || part === "." || part === ".." || part.startsWith(".") || part.endsWith(".") || part.endsWith(" ")) return false;
    if (WINDOWS_RESERVED_RE.test(part)) return false;
    if (!/^[a-zA-Z0-9._-]+$/.test(part)) return false;
  }
  return parts[parts.length - 1] === "pack.manifest.json";
}

export const PackIdSchema = z.string().refine(isValidPackId, "Invalid or reserved pack id");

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
    if (part.endsWith(".") || part.endsWith(" ")) return false;
    if (WINDOWS_RESERVED_RE.test(part)) return false;
    if (!/^[a-zA-Z0-9._-]+$/.test(part)) return false;
  }
  const last = parts[parts.length - 1]!;
  const dotIdx = last.lastIndexOf(".");
  if (dotIdx <= 0) return false;
  if (last.includes("..")) return false;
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
  license: z.string().min(1).max(300),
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
  license: z.string().min(1).max(300),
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
}).superRefine((bundle, ctx) => {
  const seen = new Set<string>();
  for (let i = 0; i < bundle.files.length; i++) {
    const rel = bundle.files[i]!.relPath;
    const key = rel.toLowerCase();
    if (seen.has(key)) {
      ctx.addIssue({
        code: "custom",
        path: ["files", i, "relPath"],
        message: `Duplicate or case-colliding pack file path: "${rel}"`,
      });
    }
    seen.add(key);
  }
});

export type PackBundle = z.infer<typeof PackBundleSchema>;

export const PackCatalogEntrySchema = z.object({
  id: z.string().regex(PACK_ID_RE),
  version: z.string().regex(SEMVER_RE),
  title: z.string().min(1).max(120),
  description: z.string().min(1).max(400),
  license: z.string().min(1).max(300),
  shareAlike: z.boolean().default(false),
  entryCount: z.number().int().min(0),
  domains: z.array(z.string().min(1)).default([]),
  includes: z.array(z.string().regex(PACK_ID_RE)).default([]),
  manifestPath: z.string().refine(isSafeManifestRelPath, "Unsafe pack manifestPath").optional(),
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

export const ActivePacksSchema = z.record(PackIdSchema, z.string().regex(SEMVER_RE));

export const PackLockEntrySchema = z.object({
  id: PackIdSchema,
  version: z.string().regex(SEMVER_RE),
  repo: z.string().regex(PACK_REPO_RE),
  commitSha: z.string().regex(SHA40_RE),
  manifestSha256: z.string().regex(SHA256_RE),
  bundleSha256: z.string().regex(SHA256_RE),
  license: z.string().min(1).max(300),
  installedAt: z.string().min(1),
  previousVersion: z.string().regex(SEMVER_RE).optional(),
  fileHashes: z.record(SafePackRelPathSchema, z.string().regex(SHA256_RE)).optional(),
});

export const PacksLockFileSchema = z.object({
  schemaVersion: z.literal(PACK_SCHEMA_VERSION),
  packs: z.record(z.string().regex(PACK_ID_RE), PackLockEntrySchema).default({}),
});

export type PackLockEntry = z.infer<typeof PackLockEntrySchema>;
export type PacksLockFile = z.infer<typeof PacksLockFileSchema>;
