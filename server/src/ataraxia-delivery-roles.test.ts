import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type AppLike = {
  request: (input: string, init?: RequestInit) => Response | Promise<Response>;
};

let app: AppLike;
const fetchSpy = vi.fn<typeof fetch>();

beforeAll(async () => {
  process.env.ATARAXIA_OPERATOR_ROLES = JSON.stringify({
    "operator@test.local": ["readonly"],
  });
  process.env.ATARAXIA_ARCHIVE_ORIGIN = "https://archive.test";
  vi.stubGlobal("fetch", fetchSpy);
  ({ app } = await import("./app.js"));
});

afterAll(() => {
  delete process.env.ATARAXIA_OPERATOR_ROLES;
  delete process.env.ATARAXIA_ARCHIVE_ORIGIN;
  vi.unstubAllGlobals();
});

describe("encrypted release ZIP verification authorization", () => {
  it("rejects operators without the publisher build/admin role before contacting the gateway", async () => {
    const response = await app.request(
      "/api/admin/ataraxia/assets/avatar.mika/releases/3/verify",
      { method: "POST" },
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
