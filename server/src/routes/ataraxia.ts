import { Hono, type Context } from "hono";
import { z } from "zod";

import {
  ataraxiaAnalyticsQuerySchema,
  ataraxiaAnalyticsSchema,
  ataraxiaAssetAvailabilitySchema,
  ataraxiaAssetSchema,
  ataraxiaAuditEntrySchema,
  ataraxiaBuildAcceptedSchema,
  ataraxiaBuildIdSchema,
  ataraxiaBuildSchema,
  ataraxiaCreateAssetInputSchema,
  ataraxiaCreateBuildInputSchema,
  ataraxiaCreateOfferInputSchema,
  ataraxiaCreateReleaseInputSchema,
  ataraxiaCustomerGrantInputSchema,
  ataraxiaCustomerLibrarySchema,
  ataraxiaCustomerSummarySchema,
  ataraxiaDeliveryManifestSchema,
  ataraxiaDeliveryUnlockSchema,
  ataraxiaHealthSchema,
  ataraxiaOfferCategorySchema,
  ataraxiaOfferSchema,
  ataraxiaPreviewSchema,
  ataraxiaPublishInputSchema,
  ataraxiaReleaseSchema,
  ataraxiaReleaseVerificationSchema,
  ataraxiaResourceIdSchema,
  ataraxiaRevisionSchema,
  ataraxiaRollbackInputSchema,
  ataraxiaSessionRefSchema,
  ataraxiaSessionRevokeInputSchema,
  ataraxiaSessionSchema,
  ataraxiaSlotSchema,
  ataraxiaSourceSchema,
  ataraxiaUpdateAssetInputSchema,
  ataraxiaUpdateOfferInputSchema,
} from "../../../shared/admin-api/index.js";
import type { AtaraxiaRole } from "../auth/roles.js";
import { config } from "../config.js";
import { adminFetch, adminUpload } from "../gateway/live.js";
import { camelize, toApiBody } from "../gateway/mappers.js";
import { verifyReleaseArchive } from "../lib/ataraxia-delivery.js";
import { HttpError } from "../lib/errors.js";
import type { AppEnv } from "../types.js";
import { jsonBody, normalizePage, readPageQuery, readUserQuery } from "./helpers.js";

const ataraxia = new Hono<AppEnv>();
const basePath = "/internal/admin/ataraxia";
const accountIdSchema = z.string().min(1).max(254)
  .regex(/^[^/\\?#\s]+$/)
  .refine((id) => id !== "." && id !== "..");
const pageEnvelopeSchema = z.union([
  z.array(z.unknown()),
  z.object({ items: z.array(z.unknown()).nullable(), nextCursor: z.string().nullish() }),
]);
const previewTypes = new Set([
  "application/octet-stream",
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "model/gltf-binary",
]);
const previewImageLimit = 4_000_000;
const previewModelLimit = 6_000_000;
const previewVideoLimit = 6_000_000;
const archiveUploadLimit = 128 * 1024 * 1024;

const readRoles: AtaraxiaRole[] = ["readonly", "publisher", "support", "audit"];
const publishRoles: AtaraxiaRole[] = ["publisher"];
// Build/admin operators own release build and archive verification actions.
const buildRoles: AtaraxiaRole[] = ["publisher"];
const supportRoles: AtaraxiaRole[] = ["support"];
const auditRoles: AtaraxiaRole[] = ["audit"];

function requireRole(c: Context<AppEnv>, roles: AtaraxiaRole[]) {
  const actor = c.get("actor");
  if (!actor.roles.some((role) => roles.includes(role))) {
    throw new HttpError(403, "FORBIDDEN", "Operator role does not permit this Ataraxia action.");
  }
}

function payloadTooLarge(limit: number) {
  return new HttpError(
    413,
    "PAYLOAD_TOO_LARGE",
    `The upload exceeds the ${limit.toLocaleString("en-US")} byte limit.`,
  );
}

function declaredContentLength(c: Context<AppEnv>): number | null {
  const raw = c.req.header("Content-Length");
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function previewLimit(type: string) {
  if (type === "model/gltf-binary") return previewModelLimit;
  if (type === "video/mp4") return previewVideoLimit;
  return previewImageLimit;
}

function isValidGlb(bytes: Uint8Array) {
  if (bytes.byteLength < 20) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) return false; // "glTF"
  if (view.getUint32(4, true) !== 2) return false;
  if (view.getUint32(8, true) !== bytes.byteLength) return false;
  const chunkLength = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  return chunkType === 0x4e4f534a && chunkLength > 0 && 20 + chunkLength <= bytes.byteLength;
}

async function readBodyWithLimit(body: ReadableStream<Uint8Array>, limit: number) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > limit) throw payloadTooLarge(limit);
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

function assetPath(id: string) {
  return "/assets/" + encodeURIComponent(ataraxiaResourceIdSchema.parse(id));
}

function offerPath(id: string) {
  return "/offers/" + encodeURIComponent(ataraxiaResourceIdSchema.parse(id));
}

function customerPath(id: string) {
  return "/customers/" + encodeURIComponent(accountIdSchema.parse(id));
}

function contractMismatch() {
  return new HttpError(502, "CONTRACT_MISMATCH", "The gateway returned an invalid Ataraxia response.");
}

function readResponse<T>(schema: z.ZodType<T>, raw: unknown) {
  const result = schema.safeParse(camelize(raw));
  if (!result.success) throw contractMismatch();
  return result.data;
}

async function request(c: Context<AppEnv>, path: string, method?: string, body?: unknown) {
  return adminFetch(basePath + path, c.get("actor"), {
    method,
    body: toApiBody(body),
    requestId: c.get("requestId"),
  });
}

const releaseVersionParamSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,8}$/, "Invalid release version.")
  .transform(Number);

async function findRelease(c: Context<AppEnv>, assetId: string, contentVersion: number) {
  let cursor: string | null = null;
  for (let pageIndex = 0; pageIndex < 10; pageIndex += 1) {
    const query = new URLSearchParams({ limit: "200", asset_id: assetId });
    if (cursor) query.set("cursor", cursor);
    const result = readResponse(pageEnvelopeSchema, await request(c, "/releases?" + query));
    let normalized;
    try {
      normalized = normalizePage(result, ataraxiaReleaseSchema);
    } catch (error) {
      if (error instanceof z.ZodError) throw contractMismatch();
      throw error;
    }
    const match = normalized.items.find(
      (release) => release.assetId === assetId && release.contentVersion === contentVersion,
    );
    if (match) return match;
    if (!normalized.nextCursor || normalized.nextCursor === cursor) break;
    cursor = normalized.nextCursor;
  }
  throw new HttpError(404, "NOT_FOUND", "Release not found.");
}

async function page<T extends z.ZodType>(
  c: Context<AppEnv>,
  path: string,
  item: T,
  filters: Record<string, string | undefined> = {},
) {
  const { limit, cursor } = readPageQuery(c);
  const query = new URLSearchParams({ limit: String(limit) });
  if (cursor) query.set("cursor", cursor);
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }

  const result = readResponse(pageEnvelopeSchema, await request(c, path + "?" + query));
  try {
    return normalizePage(result, item);
  } catch (error) {
    if (error instanceof z.ZodError) throw contractMismatch();
    throw error;
  }
}

function contentType(c: Context<AppEnv>) {
  return c.req.header("Content-Type") ?? "";
}

function mediaType(c: Context<AppEnv>) {
  return contentType(c).split(";", 1)[0].trim().toLowerCase();
}

async function upload(
  c: Context<AppEnv>,
  path: string,
  prepared?: { body: ReadableStream<Uint8Array> | Uint8Array; contentType: string; contentLength?: string },
) {
  const type = prepared?.contentType ?? contentType(c);
  const normalizedType = type.split(";", 1)[0].trim().toLowerCase();
  if (normalizedType === "multipart/form-data" && !/;\s*boundary\s*=\s*(?:"[^"]+"|[^;\s"]+)/i.test(type)) {
    throw new HttpError(400, "INVALID_REQUEST", "Multipart upload requires a boundary.");
  }

  let body = prepared?.body ?? c.req.raw.body;
  if (!body) throw new HttpError(400, "INVALID_REQUEST", "Provide a file to upload.");

  if (body instanceof ReadableStream) {
    const limit = path.startsWith("/previews/") ? previewModelLimit : archiveUploadLimit;
    let total = 0;
    body = body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        total += chunk.byteLength;
        if (total > limit) throw payloadTooLarge(limit);
        controller.enqueue(chunk);
      },
    }));
  }
  return adminUpload(basePath + path, c.get("actor"), {
    body,
    contentType: type,
    contentLength: prepared?.contentLength ?? c.req.header("Content-Length"),
    requestId: c.get("requestId"),
  });
}

ataraxia.get("/health", async (c) => {
  requireRole(c, readRoles);
  return c.json(readResponse(ataraxiaHealthSchema, await request(c, "/health")));
});

ataraxia.get("/assets", async (c) => {
  requireRole(c, readRoles);
  return c.json(await page(c, "/assets", ataraxiaAssetSchema, {
    slot: ataraxiaSlotSchema.optional().parse(c.req.query("slot")),
    availability: ataraxiaAssetAvailabilitySchema.optional().parse(c.req.query("availability")),
  }));
});

ataraxia.post("/assets", async (c) => {
  requireRole(c, publishRoles);
  const input = await jsonBody(c, ataraxiaCreateAssetInputSchema);
  const raw = await request(c, "/assets", "POST", input);
  return c.json(readResponse(ataraxiaAssetSchema, raw), 201);
});

ataraxia.put("/assets/:assetId", async (c) => {
  requireRole(c, publishRoles);
  const input = await jsonBody(c, ataraxiaUpdateAssetInputSchema);
  const raw = await request(c, assetPath(c.req.param("assetId")), "PUT", input);
  return c.json(readResponse(ataraxiaAssetSchema, raw));
});

ataraxia.post("/assets/:assetId/withdraw", async (c) => {
  requireRole(c, publishRoles);
  const raw = await request(c, assetPath(c.req.param("assetId")) + "/withdraw", "POST");
  return c.json(readResponse(ataraxiaAssetSchema, raw));
});

ataraxia.post("/previews/:mediaId", async (c) => {
  requireRole(c, publishRoles);
  const id = ataraxiaResourceIdSchema.parse(c.req.param("mediaId"));
  const type = mediaType(c);
  if (type !== "multipart/form-data" && !previewTypes.has(type)) {
    throw new HttpError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Provide an image, MP4 video, GLB model, or multipart preview upload.",
    );
  }
  const path = "/previews/" + encodeURIComponent(id);
  const limit = type === "multipart/form-data" ? previewModelLimit : previewLimit(type);
  const declared = declaredContentLength(c);
  if (declared !== null && declared > limit) throw payloadTooLarge(limit);

  if (type === "multipart/form-data") {
    const raw = await upload(c, path);
    return c.json(readResponse(ataraxiaPreviewSchema, raw), 201);
  }

  const body = c.req.raw.body;
  if (!body) throw new HttpError(400, "INVALID_REQUEST", "Provide a file to upload.");
  const bytes = await readBodyWithLimit(body, limit);
  if (type === "model/gltf-binary" && !isValidGlb(bytes)) {
    throw new HttpError(422, "VALIDATION_FAILED", "The preview file is not a valid GLB model.");
  }
  const raw = await upload(c, path, {
    body: bytes,
    contentType: type,
    contentLength: String(bytes.byteLength),
  });
  return c.json(readResponse(ataraxiaPreviewSchema, raw), 201);
});

ataraxia.get("/releases", async (c) => {
  requireRole(c, readRoles);
  return c.json(await page(c, "/releases", ataraxiaReleaseSchema, {
    asset_id: ataraxiaResourceIdSchema.optional().parse(c.req.query("assetId")),
  }));
});

ataraxia.post("/assets/:assetId/releases", async (c) => {
  requireRole(c, publishRoles);
  const path = assetPath(c.req.param("assetId")) + "/releases";
  if (mediaType(c) === "multipart/form-data") {
    const declared = declaredContentLength(c);
    if (declared !== null && declared > archiveUploadLimit) throw payloadTooLarge(archiveUploadLimit);
    const raw = await upload(c, path);
    return c.json(readResponse(ataraxiaReleaseSchema, raw), 201);
  }

  const input = await jsonBody(c, ataraxiaCreateReleaseInputSchema);
  const raw = await request(c, path, "POST", input);
  return c.json(readResponse(ataraxiaReleaseSchema, raw), 201);
});

ataraxia.post("/assets/:assetId/releases/:version/verify", async (c) => {
  requireRole(c, buildRoles);
  const assetId = ataraxiaResourceIdSchema.parse(c.req.param("assetId"));
  const contentVersion = releaseVersionParamSchema.parse(c.req.param("version"));
  const allowedOrigin = config.ataraxiaArchiveOrigin;
  if (!allowedOrigin) {
    throw new HttpError(503, "LIVE_NOT_CONFIGURED", "ATARAXIA_ARCHIVE_ORIGIN is not configured.");
  }
  const release = await findRelease(c, assetId, contentVersion);
  const manifestPath =
    assetPath(assetId) + "/releases/" + String(contentVersion) + "/delivery";
  const manifest = readResponse(ataraxiaDeliveryManifestSchema, await request(c, manifestPath));
  if (
    manifest.assetId !== assetId ||
    manifest.contentVersion !== contentVersion ||
    manifest.zipBytes !== release.archiveBytes ||
    manifest.zipSha256 !== release.sha256
  ) {
    throw new HttpError(
      502,
      "CONTRACT_MISMATCH",
      "The delivery manifest does not match the release record.",
    );
  }

  const summary = await verifyReleaseArchive({
    manifest,
    releaseSha256: release.sha256,
    allowedOrigin,
    cacheDir: config.ataraxiaArchiveCacheDir,
    unlock: async (sha256) => {
      const raw = await adminFetch(basePath + manifestPath + "/unlock", c.get("actor"), {
        method: "POST",
        headers: { "Cache-Control": "no-store" },
        requestId: c.get("requestId"),
      });
      const unlock = readResponse(ataraxiaDeliveryUnlockSchema, raw);
      if (unlock.sha256 !== sha256) {
        throw new HttpError(
          502,
          "CONTRACT_MISMATCH",
          "The unlock digest does not match the delivery manifest.",
        );
      }
      return unlock.key;
    },
  });

  c.header("Cache-Control", "no-store");
  return c.json(ataraxiaReleaseVerificationSchema.parse(summary));
});

ataraxia.get("/offers", async (c) => {
  requireRole(c, readRoles);
  return c.json(await page(c, "/offers", ataraxiaOfferSchema, {
    offer_category: ataraxiaOfferCategorySchema.optional().parse(c.req.query("offerCategory")),
  }));
});

ataraxia.post("/offers", async (c) => {
  requireRole(c, publishRoles);
  const input = await jsonBody(c, ataraxiaCreateOfferInputSchema);
  const raw = await request(c, "/offers", "POST", input);
  return c.json(readResponse(ataraxiaOfferSchema, raw), 201);
});

ataraxia.put("/offers/:offerId", async (c) => {
  requireRole(c, publishRoles);
  const input = await jsonBody(c, ataraxiaUpdateOfferInputSchema);
  const raw = await request(c, offerPath(c.req.param("offerId")), "PUT", input);
  return c.json(readResponse(ataraxiaOfferSchema, raw));
});

ataraxia.post("/offers/:offerId/delist", async (c) => {
  requireRole(c, publishRoles);
  const raw = await request(c, offerPath(c.req.param("offerId")) + "/delist", "POST");
  return c.json(readResponse(ataraxiaOfferSchema, raw));
});

ataraxia.get("/revisions", async (c) => {
  requireRole(c, readRoles);
  return c.json(await page(c, "/revisions", ataraxiaRevisionSchema));
});

ataraxia.post("/publish", async (c) => {
  requireRole(c, publishRoles);
  const input = await jsonBody(c, ataraxiaPublishInputSchema);
  const raw = await request(c, "/publish", "POST", input);
  return c.json(readResponse(ataraxiaRevisionSchema, raw));
});

ataraxia.post("/rollback", async (c) => {
  requireRole(c, publishRoles);
  const input = await jsonBody(c, ataraxiaRollbackInputSchema);
  const raw = await request(c, "/rollback", "POST", input);
  return c.json(readResponse(ataraxiaRevisionSchema, raw));
});

ataraxia.get("/customers", async (c) => {
  requireRole(c, supportRoles);
  return c.json(await page(c, "/customers", ataraxiaCustomerSummarySchema, { query: readUserQuery(c) }));
});

ataraxia.get("/customers/:accountId/library", async (c) => {
  requireRole(c, supportRoles);
  const raw = await request(c, customerPath(c.req.param("accountId")) + "/library");
  return c.json(readResponse(ataraxiaCustomerLibrarySchema, raw));
});

ataraxia.post("/customers/:accountId/refresh", async (c) => {
  requireRole(c, supportRoles);
  const raw = await request(c, customerPath(c.req.param("accountId")) + "/refresh", "POST");
  return c.json(readResponse(ataraxiaCustomerLibrarySchema, raw));
});

ataraxia.post("/customers/:accountId/grants", async (c) => {
  requireRole(c, supportRoles);
  const input = await jsonBody(c, ataraxiaCustomerGrantInputSchema);
  const raw = await request(c, customerPath(c.req.param("accountId")) + "/grants", "POST", input);
  return c.json(readResponse(ataraxiaCustomerLibrarySchema, raw));
});

ataraxia.get("/customers/:accountId/sessions", async (c) => {
  requireRole(c, supportRoles);
  return c.json(await page(c, customerPath(c.req.param("accountId")) + "/sessions", ataraxiaSessionSchema));
});

ataraxia.post("/sessions/:ref/revoke", async (c) => {
  requireRole(c, supportRoles);
  const ref = ataraxiaSessionRefSchema.parse(c.req.param("ref"));
  const input = await jsonBody(c, ataraxiaSessionRevokeInputSchema);
  await request(c, "/sessions/" + encodeURIComponent(ref) + "/revoke", "POST", input);
  return c.body(null, 204);
});

ataraxia.get("/sources", async (c) => {
  requireRole(c, readRoles);
  return c.json(await page(c, "/sources", ataraxiaSourceSchema));
});

ataraxia.post("/assets/:assetId/builds", async (c) => {
  requireRole(c, publishRoles);
  const input = await jsonBody(c, ataraxiaCreateBuildInputSchema);
  const raw = await request(c, assetPath(c.req.param("assetId")) + "/builds", "POST", input);
  return c.json(readResponse(ataraxiaBuildAcceptedSchema, raw), 202);
});

ataraxia.get("/builds/:buildId", async (c) => {
  requireRole(c, readRoles);
  const buildId = ataraxiaBuildIdSchema.parse(c.req.param("buildId"));
  const raw = await request(c, "/builds/" + encodeURIComponent(buildId));
  return c.json(readResponse(ataraxiaBuildSchema, raw));
});

ataraxia.get("/analytics", async (c) => {
  requireRole(c, auditRoles);
  const query = ataraxiaAnalyticsQuerySchema.parse({
    from: c.req.query("from"),
    to: c.req.query("to"),
    interval: c.req.query("interval") || undefined,
    release: c.req.query("release") || undefined,
    renderer: c.req.query("renderer") || undefined,
    outcome: c.req.query("outcome") || undefined,
  });
  const params = new URLSearchParams({
    from: query.from,
    to: query.to,
    interval: query.interval,
  });
  for (const key of ["release", "renderer", "outcome"] as const) {
    const value = query[key];
    if (value) params.set(key, value);
  }
  const raw = await request(c, "/analytics?" + params);
  return c.json(readResponse(ataraxiaAnalyticsSchema, raw));
});

ataraxia.get("/audit", async (c) => {
  requireRole(c, auditRoles);
  return c.json(await page(c, "/audit", ataraxiaAuditEntrySchema));
});

export { ataraxia };
