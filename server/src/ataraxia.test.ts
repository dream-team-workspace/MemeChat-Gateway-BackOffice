import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const basePath = "/api/admin/ataraxia";
const requestId = "ataraxia-contract-test";
const actor = "operator@test.local";
const timestamp = "2026-12-09T02:30:00Z";
const assetId = "furniture.official_lamp";
const accountId = "test:commerce-account";
const accountPath = "/customers/" + encodeURIComponent(accountId);
const proOfferId = "pro_monthly";
const lampOfferId = "lamp_purchase";
const thumbnailPath = "/v1/store/previews/official_lamp.webp";
const translations = {
  en_US: { name: "Official lamp", description: "A reading lamp." },
  id: { name: "Lampu", description: "Lampu baca." },
};

const assetInput = {
  slot: "furniture",
  format: "glb",
  tier: "untiered",
  defaultLocale: "en_US",
  translations,
  availability: "draft",
  previewThumbnailPath: thumbnailPath,
  placementTypes: ["surface"],
};
const upstreamAssetInput = {
  slot: "furniture",
  format: "glb",
  tier: "untiered",
  default_locale: "en_US",
  translations,
  availability: "draft",
  preview_thumbnail_path: thumbnailPath,
  placement_types: ["surface"],
};
const upstreamAsset = {
  ...upstreamAssetInput,
  asset_id: assetId,
  updated_at: timestamp,
  latest_version: 2,
};
const asset = { ...assetInput, assetId, updatedAt: timestamp, latestVersion: 2 };

const upstreamHealth = {
  published_revision: 7,
  published_etag: "store-etag",
  published_at: timestamp,
  storage_mode: "local",
  assets_total: 3,
  assets_listed: 2,
  releases_total: 4,
  offers_total: 3,
  tier_offers_total: 1,
  standalone_offers_total: 2,
  customers_total: 5,
  downloads_200: 11,
  downloads_206: 9,
  download_errors: 1,
  bytes_served: 62104,
};

const upstreamRelease = {
  asset_id: assetId,
  content_version: 2,
  pack_schema_version: 1,
  min_app_version_code: 34,
  qa_notes: "Tested on Android.",
  rights_source: "Studio asset",
  archive_path: "/v1/store/assets/furniture.official_lamp/releases/2/archive",
  archive_bytes: 1024,
  expanded_bytes: 4096,
  sha256: "a".repeat(64),
  status: "draft",
  created_at: timestamp,
};
const releaseInput = {
  contentVersion: 2,
  packSchemaVersion: 1,
  minAppVersionCode: 34,
  qaNotes: "Tested on Android.",
  rightsSource: "Studio asset",
  archivePath: upstreamRelease.archive_path,
  archiveBytes: 1024,
  expandedBytes: 4096,
  sha256: upstreamRelease.sha256,
};
const release = { ...releaseInput, assetId, status: "draft", createdAt: timestamp };

const upstreamAccount = {
  commerce_account_id: accountId,
  identity_subject: "test-auth-subject",
  revenue_cat_app_user_id: "test-revenuecat-user",
  account_tier: "pro",
};
const account = {
  commerceAccountId: accountId,
  identitySubject: "test-auth-subject",
  revenueCatAppUserId: "test-revenuecat-user",
  accountTier: "pro",
};
const upstreamLibrary = {
  ...upstreamAccount,
  manifest_revision: 7,
  verified_at: timestamp,
  asset_access: [{ asset_id: assetId, kind: "one_time", access_until: null }],
  subscriptions: [{ offer_id: proOfferId, status: "active", renews: false, access_until: timestamp }],
  unrecognized_field: "excluded from console payload",
};
const library = {
  ...account,
  manifestRevision: 7,
  verifiedAt: timestamp,
  assetAccess: [{ assetId, kind: "one_time", accessUntil: null }],
  subscriptions: [{ offerId: proOfferId, status: "active", renews: false, accessUntil: timestamp }],
};
const upstreamRevision = {
  revision: 7,
  etag: "store-etag",
  actor,
  reason: "Publish December listings",
  assets_count: 2,
  offers_count: 3,
  rollback_of: null,
  published_at: timestamp,
};
const revision = {
  revision: 7,
  etag: "store-etag",
  actor,
  reason: "Publish December listings",
  assetsCount: 2,
  offersCount: 3,
  rollbackOf: null,
  publishedAt: timestamp,
};

const offerInput = {
  platform: "google_play",
  availability: "draft",
  defaultLocale: "en_US",
  translations,
};
const upstreamOfferInput = {
  platform: "google_play",
  availability: "draft",
  default_locale: "en_US",
  translations,
};
const offerCases = [
  {
    category: "account_tier",
    offerId: proOfferId,
    input: {
      ...offerInput,
      offerCategory: "account_tier",
      tierCode: "pro",
      purchaseType: "subscription",
      storeProductId: "pro",
      basePlanId: "monthly",
      billingPeriod: "P1M",
      displayPrice: "$5.99",
      assetIds: [],
    },
    upstream: {
      ...upstreamOfferInput,
      offer_category: "account_tier",
      tier_code: "pro",
      purchase_type: "subscription",
      store_product_id: "pro",
      base_plan_id: "monthly",
      billing_period: "P1M",
      display_price: "$5.99",
      asset_ids: [],
    },
  },
  {
    category: "standalone_item",
    offerId: lampOfferId,
    input: {
      ...offerInput,
      offerCategory: "standalone_item",
      tierCode: "",
      purchaseType: "one_time",
      storeProductId: "lamp",
      displayPrice: "$1.49",
      assetIds: [assetId],
    },
    upstream: {
      ...upstreamOfferInput,
      offer_category: "standalone_item",
      tier_code: "",
      purchase_type: "one_time",
      store_product_id: "lamp",
      display_price: "$1.49",
      asset_ids: [assetId],
    },
  },
];

const gatewayFetch = vi.fn<typeof fetch>();
let app: typeof import("./app.js").app;

beforeAll(async () => {
  vi.stubGlobal("fetch", gatewayFetch);
  ({ app } = await import("./app.js"));
});

beforeEach(() => {
  gatewayFetch.mockReset();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

function gatewayResponds(body: unknown, status = 200) {
  gatewayFetch.mockResolvedValueOnce(Response.json(body, { status }));
}

function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("X-Request-Id", requestId);
  headers.set("X-Admin-Actor", "browser-supplied@test.local");
  return app.request(basePath + path, { ...init, headers });
}

function writeJson(method: "POST" | "PUT", body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

function expectGateway(path: string, method = "GET") {
  const [url, init] = gatewayFetch.mock.lastCall ?? [];
  expect(url).toBe("http://gateway.test/internal/admin/ataraxia" + path);
  expect(init?.method).toBe(method);
  const headers = new Headers(init?.headers);
  expect(headers.get("authorization")).toBe("Bearer test-secret");
  expect(headers.get("x-admin-actor")).toBe(actor);
  expect(headers.get("x-request-id")).toBe(requestId);
  return { init, headers, body: new Response(init?.body, { headers }) };
}

async function expectResponse(response: Response, status: number, body: unknown) {
  expect(response.status).toBe(status);
  expect(response.headers.get("x-request-id")).toBe(requestId);
  expect(await response.json()).toEqual(body);
}

describe("Ataraxia admin API", () => {
  it("maps delivery health and download status counters", async () => {
    gatewayResponds(upstreamHealth);
    await expectResponse(await request("/health"), 200, {
      publishedRevision: 7,
      publishedEtag: "store-etag",
      publishedAt: timestamp,
      storageMode: "local",
      assetsTotal: 3,
      assetsListed: 2,
      releasesTotal: 4,
      offersTotal: 3,
      tierOffersTotal: 1,
      standaloneOffersTotal: 2,
      customersTotal: 5,
      downloads200: 11,
      downloads206: 9,
      downloadErrors: 1,
      bytesServed: 62104,
    });
    expectGateway("/health");
  });

  it("returns a contract error for invalid delivery health data", async () => {
    gatewayResponds({ ...upstreamHealth, downloads_206: -1 });
    await expectResponse(await request("/health"), 502, {
      code: "CONTRACT_MISMATCH",
      message: "The gateway returned an invalid Ataraxia response.",
      requestId,
    });
  });

  it.each([404, 501])("preserves an upstream %i for the pending gateway state", async (status) => {
    gatewayFetch.mockResolvedValueOnce(new Response("Ataraxia route unavailable", { status }));
    await expectResponse(await request("/health"), status, {
      code: "UPSTREAM_ERROR",
      message: "Ataraxia route unavailable",
      requestId,
    });
  });

  it("lists catalog assets with filters and keeps translation locale keys intact", async () => {
    gatewayResponds({ items: [upstreamAsset], next_cursor: "next+page" });
    const response = await request("/assets?slot=furniture&availability=draft&limit=10&cursor=prior%2Bpage");
    await expectResponse(response, 200, { items: [asset], nextCursor: "next+page" });
    expectGateway("/assets?limit=10&cursor=prior%2Bpage&slot=furniture&availability=draft");
  });

  it("creates, updates, and withdraws catalog assets", async () => {
    gatewayResponds(upstreamAsset, 201);
    await expectResponse(await request("/assets", writeJson("POST", { ...assetInput, assetId })), 201, asset);
    expect(await expectGateway("/assets", "POST").body.json()).toEqual({ ...upstreamAssetInput, asset_id: assetId });

    gatewayResponds({ ...upstreamAsset, preview_thumbnail_path: null });
    const path = "/assets/" + assetId;
    await expectResponse(await request(path, writeJson("PUT", { ...assetInput, previewThumbnailPath: null })), 200, {
      ...asset,
      previewThumbnailPath: null,
    });
    expect(await expectGateway(path, "PUT").body.json()).toEqual({ ...upstreamAssetInput, preview_thumbnail_path: null });

    gatewayResponds({ ...upstreamAsset, availability: "withdrawn" });
    await expectResponse(await request(path + "/withdraw", { method: "POST" }), 200, { ...asset, availability: "withdrawn" });
    expect(expectGateway(path + "/withdraw", "POST").init?.body).toBeUndefined();
  });

  it("rejects an asset with no localized name for the default locale", async () => {
    const response = await request("/assets", writeJson("POST", { ...assetInput, assetId, defaultLocale: "fr" }));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: "VALIDATION_FAILED",
      requestId,
      details: { issues: [{ path: "translations", message: "Add a name in the default locale." }] },
    });
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("lists releases by asset and forwards JSON release registration", async () => {
    gatewayResponds([upstreamRelease]);
    await expectResponse(await request("/releases?assetId=" + assetId), 200, { items: [release], nextCursor: null });
    expectGateway("/releases?limit=50&asset_id=" + assetId);

    const path = "/assets/" + assetId + "/releases";
    gatewayResponds(upstreamRelease, 201);
    await expectResponse(await request(path, writeJson("POST", releaseInput)), 201, release);
    expect(await expectGateway(path, "POST").body.json()).toEqual({
      content_version: 2,
      pack_schema_version: 1,
      min_app_version_code: 34,
      qa_notes: "Tested on Android.",
      rights_source: "Studio asset",
      archive_path: upstreamRelease.archive_path,
      archive_bytes: 1024,
      expanded_bytes: 4096,
      sha256: upstreamRelease.sha256,
    });
  });

  it("streams a multipart release with its original boundary, metadata, and archive bytes", async () => {
    const archiveBytes = Uint8Array.of(0x50, 0x4b, 0x03, 0x04, 0x00, 0xff);
    const fields = new FormData();
    fields.set("archive", new File([archiveBytes], "official-lamp.zip", { type: "application/zip" }));
    fields.set("content_version", "2");
    fields.set("pack_schema_version", "1");
    fields.set("min_app_version_code", "34");
    fields.set("qa_notes", "Tested on Android.");
    fields.set("rights_source", "Studio asset");
    const multipart = new Response(fields);
    const contentType = multipart.headers.get("content-type") ?? "";
    const body = await multipart.arrayBuffer();
    const path = "/assets/" + assetId + "/releases";

    gatewayResponds(upstreamRelease, 201);
    await expectResponse(await request(path, {
      method: "POST",
      headers: { "Content-Type": contentType, "Content-Length": String(body.byteLength) },
      body,
    }), 201, release);

    const forwarded = expectGateway(path, "POST");
    expect(forwarded.init).toMatchObject({ duplex: "half", body: expect.any(ReadableStream) });
    expect(forwarded.headers.get("content-type")).toBe(contentType);
    expect(forwarded.headers.get("content-length")).toBe(String(body.byteLength));
    const forwardedFields = await forwarded.body.formData();
    expect(Object.fromEntries(forwardedFields)).toMatchObject({
      content_version: "2",
      pack_schema_version: "1",
      min_app_version_code: "34",
      qa_notes: "Tested on Android.",
      rights_source: "Studio asset",
    });
    const archive = forwardedFields.get("archive");
    expect(archive).toBeInstanceOf(File);
    if (!(archive instanceof File)) throw new Error("Gateway upload did not contain a file.");
    expect(archive.name).toBe("official-lamp.zip");
    expect(archive.type).toBe("application/zip");
    expect(new Uint8Array(await archive.arrayBuffer())).toEqual(archiveBytes);
  });

  it("rejects a multipart release without a boundary before contacting the gateway", async () => {
    const response = await request("/assets/" + assetId + "/releases", {
      method: "POST",
      headers: { "Content-Type": "multipart/form-data" },
      body: "missing boundary",
    });
    await expectResponse(response, 400, {
      code: "INVALID_REQUEST",
      message: "Multipart upload requires a boundary.",
      requestId,
    });
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("streams a preview with its media type and bytes intact", async () => {
    const bytes = Uint8Array.of(0x52, 0x49, 0x46, 0x46, 0xff);
    const mediaId = "official_lamp.webp";
    const path = "/previews/" + mediaId;
    gatewayResponds({ media_id: mediaId, path: thumbnailPath }, 201);

    await expectResponse(await request(path, {
      method: "POST",
      headers: { "Content-Type": "image/webp" },
      body: bytes,
    }), 201, { mediaId, path: thumbnailPath });
    const forwarded = expectGateway(path, "POST");
    expect(forwarded.headers.get("content-type")).toBe("image/webp");
    expect(new Uint8Array(await forwarded.body.arrayBuffer())).toEqual(bytes);
  });

  it("rejects unsupported preview media before contacting the gateway", async () => {
    const response = await request("/previews/official_lamp.webp", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "Unsupported preview",
    });
    expect(response.status).toBe(415);
    expect(await response.json()).toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE", requestId });
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("preserves preview_model_path when creating an asset", async () => {
    const previewModelPath = "/v1/store/previews/mika-model-preview.glb";
    const path = "/assets";
    gatewayResponds({ ...upstreamAsset, preview_model_path: previewModelPath }, 201);
    await expectResponse(await request(path, writeJson("POST", {
      ...assetInput,
      assetId,
      previewModelPath,
    })), 201, { ...asset, previewModelPath });
    expect(await expectGateway(path, "POST").body.json()).toEqual({
      ...upstreamAssetInput,
      asset_id: assetId,
      preview_model_path: previewModelPath,
    });
  });

  it("accepts a validated GLB preview model and forwards its bytes", async () => {
    const jsonChunk = new TextEncoder().encode("{}");
    const padded = Math.ceil(jsonChunk.byteLength / 4) * 4;
    const total = 12 + 8 + padded;
    const glb = new Uint8Array(total);
    const view = new DataView(glb.buffer);
    view.setUint32(0, 0x46546c67, true);
    view.setUint32(4, 2, true);
    view.setUint32(8, total, true);
    view.setUint32(12, padded, true);
    view.setUint32(16, 0x4e4f534a, true);
    glb.set(jsonChunk, 20);
    const mediaId = "mika_preview.glb";
    const path = "/previews/" + mediaId;
    gatewayResponds({ media_id: mediaId, path: "/v1/store/previews/" + mediaId }, 201);

    await expectResponse(await request(path, {
      method: "POST",
      headers: { "Content-Type": "model/gltf-binary" },
      body: glb,
    }), 201, { mediaId, path: "/v1/store/previews/" + mediaId });
    const forwarded = expectGateway(path, "POST");
    expect(forwarded.headers.get("content-type")).toBe("model/gltf-binary");
    expect(new Uint8Array(await forwarded.body.arrayBuffer())).toEqual(glb);
  });

  it("rejects an invalid GLB preview header before contacting the gateway", async () => {
    gatewayFetch.mockClear();
    const response = await request("/previews/broken.glb", {
      method: "POST",
      headers: { "Content-Type": "model/gltf-binary" },
      body: Uint8Array.of(0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09),
    });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ code: "VALIDATION_FAILED", requestId });
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("enforces preview image and GLB byte limits before contacting the gateway", async () => {
    const image = await request("/previews/too-large.png", {
      method: "POST",
      headers: { "Content-Type": "image/png", "Content-Length": "4000001" },
      body: Uint8Array.of(1, 2, 3),
    });
    expect(image.status).toBe(413);
    expect(await image.json()).toMatchObject({ code: "PAYLOAD_TOO_LARGE", requestId });

    const model = await request("/previews/too-large.glb", {
      method: "POST",
      headers: { "Content-Type": "model/gltf-binary", "Content-Length": "6000001" },
      body: Uint8Array.of(1, 2, 3),
    });
    expect(model.status).toBe(413);
    expect(await model.json()).toMatchObject({ code: "PAYLOAD_TOO_LARGE", requestId });
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("enforces the compressed archive limit on multipart release uploads", async () => {
    const response = await request("/assets/" + assetId + "/releases", {
      method: "POST",
      headers: {
        "Content-Type": "multipart/form-data; boundary=test",
        "Content-Length": String(128 * 1024 * 1024 + 1),
      },
      body: "archive",
    });
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ code: "PAYLOAD_TOO_LARGE", requestId });
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it.each(offerCases)("lists, creates, updates, and delists a $category offer", async ({ category, offerId, input, upstream }) => {
    const { tier_code: tierCode, ...upstreamFields } = upstream;
    const gatewayOffer = {
      ...upstreamFields,
      ...(tierCode ? { tier_code: tierCode } : {}),
      offer_id: offerId,
      updated_at: timestamp,
    };
    const offer = { ...input, offerId, updatedAt: timestamp };
    gatewayResponds({ items: [gatewayOffer], next_cursor: null });
    await expectResponse(await request("/offers?offerCategory=" + category), 200, { items: [offer], nextCursor: null });
    expectGateway("/offers?limit=50&offer_category=" + category);

    gatewayResponds(gatewayOffer, 201);
    await expectResponse(await request("/offers", writeJson("POST", { ...input, offerId })), 201, offer);
    expect(await expectGateway("/offers", "POST").body.json()).toEqual({ ...upstream, offer_id: offerId });

    gatewayResponds({ ...gatewayOffer, display_price: "$1.99" });
    const path = "/offers/" + offerId;
    await expectResponse(await request(path, writeJson("PUT", { ...input, displayPrice: "$1.99" })), 200, {
      ...offer,
      displayPrice: "$1.99",
    });
    expect(await expectGateway(path, "PUT").body.json()).toEqual({ ...upstream, display_price: "$1.99" });

    gatewayResponds({ ...gatewayOffer, availability: "delisted" });
    await expectResponse(await request(path + "/delist", { method: "POST" }), 200, { ...offer, availability: "delisted" });
    expect(expectGateway(path + "/delist", "POST").init?.body).toBeUndefined();
  });

  it.each([
    { ...offerCases[0].input, offerId: proOfferId, tierCode: "" },
    { ...offerCases[1].input, offerId: lampOfferId, tierCode: "pro" },
  ])("rejects a $offerCategory offer with a mismatched tier code", async (input) => {
    const response = await request("/offers", writeJson("POST", input));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: "VALIDATION_FAILED",
      details: { issues: [{ path: "tierCode" }] },
      requestId,
    });
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("lists revision history and forwards optimistic-lock and idempotency fields for publish and rollback", async () => {
    gatewayResponds({ items: [upstreamRevision], next_cursor: "old-revisions" });
    await expectResponse(await request("/revisions?cursor=recent"), 200, { items: [revision], nextCursor: "old-revisions" });
    expectGateway("/revisions?limit=50&cursor=recent");

    gatewayResponds(upstreamRevision);
    const publish = { expectedRevision: 6, idempotencyKey: "publish-7", reason: revision.reason };
    await expectResponse(await request("/publish", writeJson("POST", publish)), 200, revision);
    expect(await expectGateway("/publish", "POST").body.json()).toEqual({
      expected_revision: 6,
      idempotency_key: "publish-7",
      reason: revision.reason,
    });

    gatewayResponds({ ...upstreamRevision, revision: 8, reason: "Restore storefront", rollback_of: 5 });
    const rollback = { targetRevision: 5, expectedRevision: 7, idempotencyKey: "rollback-8", reason: "Restore storefront" };
    await expectResponse(await request("/rollback", writeJson("POST", rollback)), 200, {
      ...revision,
      revision: 8,
      reason: "Restore storefront",
      rollbackOf: 5,
    });
    expect(await expectGateway("/rollback", "POST").body.json()).toEqual({
      target_revision: 5,
      expected_revision: 7,
      idempotency_key: "rollback-8",
      reason: "Restore storefront",
    });
  });

  it("preserves a publish conflict from the gateway", async () => {
    const error = { code: "REVISION_CONFLICT", message: "Expected revision does not match current revision." };
    gatewayResponds(error, 409);
    const response = await request("/publish", writeJson("POST", {
      expectedRevision: 6,
      idempotencyKey: "stale-publish",
      reason: "Publish new offers",
    }));
    await expectResponse(response, 409, { ...error, requestId });
    expectGateway("/publish", "POST");
  });

  it("searches the customer directory and maps its cursor", async () => {
    gatewayResponds({ items: [{ ...upstreamAccount, grants_count: 2, updated_at: timestamp }], next_cursor: "more" });
    const response = await request("/customers?query=%20test%3Acommerce-account%20");
    await expectResponse(response, 200, { items: [{ ...account, grantsCount: 2, updatedAt: timestamp }], nextCursor: "more" });
    expectGateway("/customers?limit=50&query=test%3Acommerce-account");
  });

  it("reads a verified library and refreshes evidence for the selected customer", async () => {
    gatewayResponds(upstreamLibrary);
    await expectResponse(await request(accountPath + "/library"), 200, library);
    expectGateway(accountPath + "/library");

    const verifiedAt = "2026-12-09T02:35:00Z";
    gatewayResponds({ ...upstreamLibrary, verified_at: verifiedAt });
    await expectResponse(await request(accountPath + "/refresh", { method: "POST" }), 200, { ...library, verifiedAt });
    expect(expectGateway(accountPath + "/refresh", "POST").init?.body).toBeUndefined();
  });

  it.each([
    { action: "grant", offerId: proOfferId, kind: "subscription", durationDays: 30 },
    { action: "grant", offerId: lampOfferId, kind: "one_time" },
    { action: "revoke", offerId: lampOfferId, kind: "one_time" },
  ])("forwards support $action for a $kind offer and returns the updated library", async (input) => {
    const expected = input.action === "revoke" ? { ...library, assetAccess: [] } : library;
    gatewayResponds({
      ...upstreamLibrary,
      asset_access: input.action === "revoke" ? [] : upstreamLibrary.asset_access,
    });
    const path = accountPath + "/grants";
    const payload = { ...input, reason: "  Support case 123  " };
    await expectResponse(await request(path, writeJson("POST", payload)), 200, expected);
    expect(await expectGateway(path, "POST").body.json()).toEqual({
      action: input.action,
      offer_id: input.offerId,
      kind: input.kind,
      ...("durationDays" in input ? { duration_days: input.durationDays } : {}),
      reason: "Support case 123",
    });
  });

  it("rejects a subscription grant without a duration", async () => {
    const response = await request(accountPath + "/grants", writeJson("POST", {
      action: "grant", offerId: proOfferId, kind: "subscription", reason: "Support case 123",
    }));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: "VALIDATION_FAILED",
      details: { issues: [{ path: "durationDays" }] },
      requestId,
    });
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("reads the append-only audit log and carries its opaque cursor to the next request", async () => {
    gatewayResponds({
      items: [{
        id: 53, actor, action: "asset_withdrawn", target_type: "asset", target_id: assetId,
        reason: "Rights expired", created_at: timestamp, before_state: { availability: "listed" },
      }],
      next_cursor: "53|older+page",
    });
    await expectResponse(await request("/audit?limit=1"), 200, {
      items: [{
        id: 53, actor, action: "asset_withdrawn", targetType: "asset", targetId: assetId,
        reason: "Rights expired", createdAt: timestamp,
      }],
      nextCursor: "53|older+page",
    });
    expectGateway("/audit?limit=1");

    gatewayResponds({ items: null });
    await expectResponse(await request("/audit?limit=1&cursor=53%7Colder%2Bpage"), 200, { items: [], nextCursor: null });
    expectGateway("/audit?limit=1&cursor=53%7Colder%2Bpage");
  });

  it("rejects audit writes and invalid list limits before calling the gateway", async () => {
    expect((await request("/audit", writeJson("POST", {}))).status).toBe(404);
    expect((await request("/audit?limit=201")).status).toBe(422);
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("forwards trusted actor and role headers and strips browser-supplied roles", async () => {
    gatewayResponds(upstreamHealth);
    await expectResponse(await request("/health", {
      headers: { "X-Admin-Roles": "audit", "X-Ataraxia-Roles": "audit" },
    }), 200, {
      publishedRevision: 7,
      publishedEtag: "store-etag",
      publishedAt: timestamp,
      storageMode: "local",
      assetsTotal: 3,
      assetsListed: 2,
      releasesTotal: 4,
      offersTotal: 3,
      tierOffersTotal: 1,
      standaloneOffersTotal: 2,
      customersTotal: 5,
      downloads200: 11,
      downloads206: 9,
      downloadErrors: 1,
      bytesServed: 62104,
    });
    const forwarded = expectGateway("/health");
    expect(forwarded.headers.get("x-admin-roles")).toBe("readonly,publisher,support,audit");
  });

  it("lists sanitized source inventory without bucket locations", async () => {
    const upstreamSource = {
      source_id: "mika_v002_source",
      format: "glb",
      bytes: 10114700,
      sha256: "b".repeat(64),
      rights_source: "Studio asset",
      rights_cleared: true,
      xml_status: "present",
      unresolved_mappings: [],
      encryption_status: "encrypted",
      updated_at: timestamp,
      bucket_key: "private/should-not-leak.glb",
      object_url: "https://bucket.invalid/private",
    };
    gatewayResponds({ items: [upstreamSource], next_cursor: "source-next" });
    await expectResponse(await request("/sources?limit=10"), 200, {
      items: [{
        sourceId: "mika_v002_source",
        format: "glb",
        bytes: 10114700,
        sha256: "b".repeat(64),
        rightsSource: "Studio asset",
        rightsCleared: true,
        xmlStatus: "present",
        unresolvedMappings: [],
        encryptionStatus: "encrypted",
        updatedAt: timestamp,
      }],
      nextCursor: "source-next",
    });
    expectGateway("/sources?limit=10");
  });

  it("starts an asynchronous build for an approved logical source and reads its status", async () => {
    const buildPath = "/assets/" + assetId + "/builds";
    gatewayResponds({ build_id: "build-42", bucket_key: "private/key" }, 202);
    await expectResponse(await request(buildPath, writeJson("POST", {
      sourceId: "mika_v002_source",
      contentVersion: 3,
    })), 202, { buildId: "build-42" });
    expect(await expectGateway(buildPath, "POST").body.json()).toEqual({
      source_id: "mika_v002_source",
      content_version: 3,
    });

    const upstreamBuild = {
      build_id: "build-42",
      asset_id: assetId,
      source_id: "mika_v002_source",
      content_version: 3,
      status: "validated",
      sha256: "c".repeat(64),
      archive_bytes: 2048,
      expanded_bytes: 8192,
      xml_status: "present",
      unresolved_mappings: [],
      rights_cleared: true,
      encryption_status: "encrypted",
      failure_code: null,
      failure_message: null,
      created_at: timestamp,
      updated_at: timestamp,
      object_key: "private/key",
    };
    gatewayResponds(upstreamBuild);
    await expectResponse(await request("/builds/build-42"), 200, {
      buildId: "build-42",
      assetId,
      sourceId: "mika_v002_source",
      contentVersion: 3,
      status: "validated",
      sha256: "c".repeat(64),
      archiveBytes: 2048,
      expandedBytes: 8192,
      xmlStatus: "present",
      unresolvedMappings: [],
      rightsCleared: true,
      encryptionStatus: "encrypted",
      failureCode: null,
      failureMessage: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    expectGateway("/builds/build-42");
  });

  it("rejects invalid build inputs and build ids before contacting the gateway", async () => {
    const badSource = await request("/assets/" + assetId + "/builds", writeJson("POST", {
      sourceId: "..",
      contentVersion: 1,
    }));
    expect(badSource.status).toBe(422);
    gatewayFetch.mockClear();
    const badId = await request("/builds/..%2Fsecret");
    expect([400, 404, 422]).toContain(badId.status);
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("lists masked customer sessions and revokes one with a reason", async () => {
    const sessionRef = "sess_****a1b2";
    const upstreamSession = {
      ref: sessionRef,
      created_at: timestamp,
      expires_at: "2026-12-09T02:45:00Z",
      revoked_at: null,
      state: "active",
      handle: "raw-handle-must-not-leak",
      digest: "digest-must-not-leak",
    };
    gatewayResponds({ items: [upstreamSession], next_cursor: null });
    await expectResponse(await request(accountPath + "/sessions"), 200, {
      items: [{
        ref: sessionRef,
        createdAt: timestamp,
        expiresAt: "2026-12-09T02:45:00Z",
        revokedAt: null,
        state: "active",
      }],
      nextCursor: null,
    });
    expectGateway(accountPath + "/sessions?limit=50");

    const revokePath = "/sessions/" + encodeURIComponent(sessionRef) + "/revoke";
    gatewayFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const response = await request(revokePath, writeJson("POST", { reason: "  Lost device  " }));
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(await expectGateway(revokePath, "POST").body.json()).toEqual({ reason: "Lost device" });
  });

  it("rejects a session revoke without a reason before contacting the gateway", async () => {
    const response = await request("/sessions/sess_masked_a1b2/revoke", writeJson("POST", { reason: "  " }));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: "VALIDATION_FAILED",
      details: { issues: [{ path: "reason" }] },
      requestId,
    });
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("returns scoped durable analytics buckets, totals, and coverage metadata", async () => {
    const metrics = {
      requests_total: 120,
      requests_failed: 3,
      request_error_rate: 0.025,
      latency_p50_ms: 42,
      latency_p95_ms: 180,
      bytes_delivered: 5000000,
      bytes_read_upstream: 6000000,
      downloads_200: 100,
      downloads_206: 19,
      downloads_416: 1,
      install_attempts: 12,
      install_successes: 10,
      mount_attempts: 11,
      mount_successes: 9,
      install_success_rate: 0.833,
      mount_success_rate: 0.818,
    };
    const camelMetrics = {
      requestsTotal: 120,
      requestsFailed: 3,
      requestErrorRate: 0.025,
      latencyP50Ms: 42,
      latencyP95Ms: 180,
      bytesDelivered: 5000000,
      bytesReadUpstream: 6000000,
      downloads200: 100,
      downloads206: 19,
      downloads416: 1,
      installAttempts: 12,
      installSuccesses: 10,
      mountAttempts: 11,
      mountSuccesses: 9,
      installSuccessRate: 0.833,
      mountSuccessRate: 0.818,
    };
    gatewayResponds({
      from: "2026-12-01",
      to: "2026-12-07",
      interval: "day",
      buckets: [{
        bucket_start: "2026-12-01T00:00:00Z",
        release: "mika_v002",
        renderer: "glb",
        outcome: "install_verified",
        ...metrics,
        raw_error_text: "private detail",
      }],
      totals: metrics,
      meta: {
        consent_coverage: 0.8,
        ingestion_lag_seconds: 15,
        missing_samples: false,
        delayed: false,
        raw_header: "ignored",
      },
    });
    await expectResponse(await request(
      "/analytics?from=2026-12-01&to=2026-12-07&interval=day&release=mika_v002&renderer=glb&outcome=install_verified",
    ), 200, {
      from: "2026-12-01",
      to: "2026-12-07",
      interval: "day",
      buckets: [{
        bucketStart: "2026-12-01T00:00:00Z",
        release: "mika_v002",
        renderer: "glb",
        outcome: "install_verified",
        ...camelMetrics,
      }],
      totals: camelMetrics,
      meta: {
        consentCoverage: 0.8,
        ingestionLagSeconds: 15,
        missingSamples: false,
        delayed: false,
      },
    });
    expectGateway(
      "/analytics?from=2026-12-01&to=2026-12-07&interval=day&release=mika_v002&renderer=glb&outcome=install_verified",
    );
  });

  it("defaults analytics interval to day and validates dates and the 31-day cap", async () => {
    const metrics = {
      requests_total: 0,
      requests_failed: 0,
      request_error_rate: 0,
      latency_p50_ms: null,
      latency_p95_ms: null,
      bytes_delivered: 0,
      bytes_read_upstream: 0,
      downloads_200: 0,
      downloads_206: 0,
      downloads_416: 0,
      install_attempts: 0,
      install_successes: 0,
      mount_attempts: 0,
      mount_successes: 0,
      install_success_rate: null,
      mount_success_rate: null,
    };
    const camelMetrics = {
      requestsTotal: 0,
      requestsFailed: 0,
      requestErrorRate: 0,
      latencyP50Ms: null,
      latencyP95Ms: null,
      bytesDelivered: 0,
      bytesReadUpstream: 0,
      downloads200: 0,
      downloads206: 0,
      downloads416: 0,
      installAttempts: 0,
      installSuccesses: 0,
      mountAttempts: 0,
      mountSuccesses: 0,
      installSuccessRate: null,
      mountSuccessRate: null,
    };
    gatewayResponds({
      from: "2026-12-01",
      to: "2026-12-01",
      interval: "day",
      buckets: [],
      totals: metrics,
      meta: {
        consent_coverage: null,
        ingestion_lag_seconds: null,
        missing_samples: true,
        delayed: true,
      },
    });
    await expectResponse(await request("/analytics?from=2026-12-01&to=2026-12-01"), 200, {
      from: "2026-12-01",
      to: "2026-12-01",
      interval: "day",
      buckets: [],
      totals: camelMetrics,
      meta: {
        consentCoverage: null,
        ingestionLagSeconds: null,
        missingSamples: true,
        delayed: true,
      },
    });
    expectGateway("/analytics?from=2026-12-01&to=2026-12-01&interval=day");

    gatewayFetch.mockClear();
    const tooLong = await request("/analytics?from=2026-12-01&to=2027-01-05");
    expect(tooLong.status).toBe(422);
    const invalidDate = await request("/analytics?from=2026-02-30&to=2026-03-01");
    expect(invalidDate.status).toBe(422);
    const missingDates = await request("/analytics?from=2026-12-01");
    expect(missingDates.status).toBe(422);
    const badInterval = await request("/analytics?from=2026-12-01&to=2026-12-02&interval=week");
    expect(badInterval.status).toBe(422);
    const badFilter = await request("/analytics?from=2026-12-01&to=2026-12-02&renderer=../secret");
    expect(badFilter.status).toBe(422);
    expect(gatewayFetch).not.toHaveBeenCalled();
  });
});
