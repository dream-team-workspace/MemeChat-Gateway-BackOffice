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
    expect(await response.json()).toMatchObject({ code: "INVALID_REQUEST", requestId });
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
});
