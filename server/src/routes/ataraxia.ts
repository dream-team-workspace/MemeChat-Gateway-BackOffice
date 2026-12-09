import { Hono, type Context } from "hono";
import { z } from "zod";

import {
  ataraxiaAssetAvailabilitySchema,
  ataraxiaAssetSchema,
  ataraxiaAuditEntrySchema,
  ataraxiaCreateAssetInputSchema,
  ataraxiaCreateOfferInputSchema,
  ataraxiaCreateReleaseInputSchema,
  ataraxiaCustomerGrantInputSchema,
  ataraxiaCustomerLibrarySchema,
  ataraxiaCustomerSummarySchema,
  ataraxiaHealthSchema,
  ataraxiaOfferCategorySchema,
  ataraxiaOfferSchema,
  ataraxiaPreviewSchema,
  ataraxiaPublishInputSchema,
  ataraxiaReleaseSchema,
  ataraxiaResourceIdSchema,
  ataraxiaRevisionSchema,
  ataraxiaRollbackInputSchema,
  ataraxiaSlotSchema,
  ataraxiaUpdateAssetInputSchema,
  ataraxiaUpdateOfferInputSchema,
} from "../../../shared/admin-api/index.js";
import { adminFetch, adminUpload } from "../gateway/live.js";
import { camelize, toApiBody } from "../gateway/mappers.js";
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
]);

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

async function upload(c: Context<AppEnv>, path: string) {
  const type = contentType(c);
  if (mediaType(c) === "multipart/form-data" && !/;\s*boundary\s*=\s*(?:"[^"]+"|[^;\s"]+)/i.test(type)) {
    throw new HttpError(400, "INVALID_REQUEST", "Multipart upload requires a boundary.");
  }

  const body = c.req.raw.body;
  if (!body) throw new HttpError(400, "INVALID_REQUEST", "Provide a file to upload.");

  return adminUpload(basePath + path, c.get("actor"), {
    body,
    contentType: type,
    contentLength: c.req.header("Content-Length"),
    requestId: c.get("requestId"),
  });
}

ataraxia.get("/health", async (c) =>
  c.json(readResponse(ataraxiaHealthSchema, await request(c, "/health"))),
);

ataraxia.get("/assets", async (c) =>
  c.json(await page(c, "/assets", ataraxiaAssetSchema, {
    slot: ataraxiaSlotSchema.optional().parse(c.req.query("slot")),
    availability: ataraxiaAssetAvailabilitySchema.optional().parse(c.req.query("availability")),
  })),
);

ataraxia.post("/assets", async (c) => {
  const input = await jsonBody(c, ataraxiaCreateAssetInputSchema);
  const raw = await request(c, "/assets", "POST", input);
  return c.json(readResponse(ataraxiaAssetSchema, raw), 201);
});

ataraxia.put("/assets/:assetId", async (c) => {
  const input = await jsonBody(c, ataraxiaUpdateAssetInputSchema);
  const raw = await request(c, assetPath(c.req.param("assetId")), "PUT", input);
  return c.json(readResponse(ataraxiaAssetSchema, raw));
});

ataraxia.post("/assets/:assetId/withdraw", async (c) => {
  const raw = await request(c, assetPath(c.req.param("assetId")) + "/withdraw", "POST");
  return c.json(readResponse(ataraxiaAssetSchema, raw));
});

ataraxia.post("/previews/:mediaId", async (c) => {
  const id = ataraxiaResourceIdSchema.parse(c.req.param("mediaId"));
  const type = mediaType(c);
  if (type !== "multipart/form-data" && !previewTypes.has(type)) {
    throw new HttpError(415, "INVALID_REQUEST", "Provide an image, MP4 video, or multipart preview upload.");
  }
  const raw = await upload(c, "/previews/" + encodeURIComponent(id));
  return c.json(readResponse(ataraxiaPreviewSchema, raw), 201);
});

ataraxia.get("/releases", async (c) =>
  c.json(await page(c, "/releases", ataraxiaReleaseSchema, {
    asset_id: ataraxiaResourceIdSchema.optional().parse(c.req.query("assetId")),
  })),
);

ataraxia.post("/assets/:assetId/releases", async (c) => {
  const path = assetPath(c.req.param("assetId")) + "/releases";
  if (mediaType(c) === "multipart/form-data") {
    const raw = await upload(c, path);
    return c.json(readResponse(ataraxiaReleaseSchema, raw), 201);
  }

  const input = await jsonBody(c, ataraxiaCreateReleaseInputSchema);
  const raw = await request(c, path, "POST", input);
  return c.json(readResponse(ataraxiaReleaseSchema, raw), 201);
});

ataraxia.get("/offers", async (c) =>
  c.json(await page(c, "/offers", ataraxiaOfferSchema, {
    offer_category: ataraxiaOfferCategorySchema.optional().parse(c.req.query("offerCategory")),
  })),
);

ataraxia.post("/offers", async (c) => {
  const input = await jsonBody(c, ataraxiaCreateOfferInputSchema);
  const raw = await request(c, "/offers", "POST", input);
  return c.json(readResponse(ataraxiaOfferSchema, raw), 201);
});

ataraxia.put("/offers/:offerId", async (c) => {
  const input = await jsonBody(c, ataraxiaUpdateOfferInputSchema);
  const raw = await request(c, offerPath(c.req.param("offerId")), "PUT", input);
  return c.json(readResponse(ataraxiaOfferSchema, raw));
});

ataraxia.post("/offers/:offerId/delist", async (c) => {
  const raw = await request(c, offerPath(c.req.param("offerId")) + "/delist", "POST");
  return c.json(readResponse(ataraxiaOfferSchema, raw));
});

ataraxia.get("/revisions", async (c) =>
  c.json(await page(c, "/revisions", ataraxiaRevisionSchema)),
);

ataraxia.post("/publish", async (c) => {
  const input = await jsonBody(c, ataraxiaPublishInputSchema);
  const raw = await request(c, "/publish", "POST", input);
  return c.json(readResponse(ataraxiaRevisionSchema, raw));
});

ataraxia.post("/rollback", async (c) => {
  const input = await jsonBody(c, ataraxiaRollbackInputSchema);
  const raw = await request(c, "/rollback", "POST", input);
  return c.json(readResponse(ataraxiaRevisionSchema, raw));
});

ataraxia.get("/customers", async (c) =>
  c.json(await page(c, "/customers", ataraxiaCustomerSummarySchema, { query: readUserQuery(c) })),
);

ataraxia.get("/customers/:accountId/library", async (c) => {
  const raw = await request(c, customerPath(c.req.param("accountId")) + "/library");
  return c.json(readResponse(ataraxiaCustomerLibrarySchema, raw));
});

ataraxia.post("/customers/:accountId/refresh", async (c) => {
  const raw = await request(c, customerPath(c.req.param("accountId")) + "/refresh", "POST");
  return c.json(readResponse(ataraxiaCustomerLibrarySchema, raw));
});

ataraxia.post("/customers/:accountId/grants", async (c) => {
  const input = await jsonBody(c, ataraxiaCustomerGrantInputSchema);
  const raw = await request(c, customerPath(c.req.param("accountId")) + "/grants", "POST", input);
  return c.json(readResponse(ataraxiaCustomerLibrarySchema, raw));
});

ataraxia.get("/audit", async (c) => c.json(await page(c, "/audit", ataraxiaAuditEntrySchema)));

export { ataraxia };
