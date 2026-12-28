import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

process.env.ATARAXIA_OPERATOR_ROLES = JSON.stringify({
  "operator@test.local": ["readonly"],
});

const basePath = "/api/admin/ataraxia";
const requestId = "ataraxia-role-test";
const actor = "operator@test.local";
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
  delete process.env.ATARAXIA_OPERATOR_ROLES;
});

function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("X-Request-Id", requestId);
  headers.set("X-Admin-Actor", "spoofed@test.local");
  headers.set("X-Admin-Roles", "publisher,support,audit");
  return app.request(basePath + path, { ...init, headers });
}

describe("Ataraxia role enforcement", () => {
  it("denies support mutations and audit views for a read-only operator", async () => {
    const revoke = await request("/sessions/sess_masked_a1b2/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Lost device" }),
    });
    expect(revoke.status).toBe(403);
    expect(await revoke.json()).toEqual({
      code: "FORBIDDEN",
      message: "Operator role does not permit this Ataraxia action.",
      requestId,
    });

    const publish = await request("/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, idempotencyKey: "publish", reason: "Test" }),
    });
    expect(publish.status).toBe(403);

    const analytics = await request("/analytics?from=2026-12-01&to=2026-12-02");
    expect(analytics.status).toBe(403);
    expect(gatewayFetch).not.toHaveBeenCalled();
  });

  it("allows read-only delivery health and forwards only the trusted role claim", async () => {
    gatewayFetch.mockResolvedValueOnce(Response.json({
      published_revision: 0,
      published_etag: null,
      published_at: null,
      storage_mode: "local",
      assets_total: 0,
      assets_listed: 0,
      releases_total: 0,
      offers_total: 0,
      tier_offers_total: 0,
      standalone_offers_total: 0,
      customers_total: 0,
      downloads_200: 0,
      downloads_206: 0,
      download_errors: 0,
      bytes_served: 0,
    }));
    const response = await request("/health");
    expect(response.status).toBe(200);
    const [url, init] = gatewayFetch.mock.lastCall ?? [];
    expect(url).toBe("http://gateway.test/internal/admin/ataraxia/health");
    const headers = new Headers(init?.headers);
    expect(headers.get("x-admin-actor")).toBe(actor);
    expect(headers.get("x-admin-roles")).toBe("readonly");
    expect(headers.get("x-request-id")).toBe(requestId);
  });
});
