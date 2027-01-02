import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

type AppLike = {
  request: (input: string, init?: RequestInit) => Response | Promise<Response>;
};

const baseUrl = "/api/admin/ataraxia";
const assetId = "avatar.mika";
const contentVersion = 3;
const timestamp = "2027-01-01T00:00:00Z";
const archiveOrigin = "https://archive.test";

type RecordedCall = {
  url: string;
  method: string;
  headers: Headers;
  body: string | null;
  redirect: RequestRedirect | undefined;
};

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

type ZipEntryInput = {
  name: string;
  data: Buffer;
  method?: 0 | 8;
  externalAttributes?: number;
  declaredUncompressed?: number;
};

function buildZip(entries: ZipEntryInput[]) {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const method = entry.method ?? 0;
    const compressed = method === 8 ? deflateRawSync(entry.data) : entry.data;
    const uncompressedSize = entry.declaredUncompressed ?? entry.data.byteLength;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc32(entry.data), 14);
    local.writeUInt32LE(compressed.byteLength, 18);
    local.writeUInt32LE(uncompressedSize, 22);
    local.writeUInt16LE(name.byteLength, 26);
    parts.push(local, name, compressed);

    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(0x0314, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0, 8);
    header.writeUInt16LE(method, 10);
    header.writeUInt32LE(crc32(entry.data), 16);
    header.writeUInt32LE(compressed.byteLength, 20);
    header.writeUInt32LE(uncompressedSize, 24);
    header.writeUInt16LE(name.byteLength, 28);
    header.writeUInt32LE((entry.externalAttributes ?? 0o100644 << 16) >>> 0, 38);
    header.writeUInt32LE(offset, 42);
    central.push(header, name);
    offset += local.byteLength + name.byteLength + compressed.byteLength;
  }
  const centralBuffer = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuffer.byteLength, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralBuffer, eocd]);
}

const chunkBytes = 1024 * 1024;

function encryptZip(zip: Buffer, zipSha256: string, key: Buffer) {
  const frames: Buffer[] = [];
  let offset = 0;
  let index = 0;
  while (offset < zip.byteLength) {
    const chunk = zip.subarray(offset, Math.min(offset + chunkBytes, zip.byteLength));
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce, { authTagLength: 16 });
    cipher.setAAD(
      Buffer.from(`ataraxia-zip-v1:${zipSha256}:${index}:${chunk.byteLength}`, "utf8"),
    );
    const encrypted = Buffer.concat([cipher.update(chunk), cipher.final()]);
    frames.push(nonce, encrypted, cipher.getAuthTag());
    offset += chunk.byteLength;
    index += 1;
  }
  return Buffer.concat(frames);
}

function sha256(data: Uint8Array) {
  return createHash("sha256").update(data).digest("hex");
}

type Fixture = {
  zip: Buffer;
  zipSha256: string;
  keyBase64: string;
  cipher: Buffer;
  cipherSha256: string;
  manifest: Record<string, unknown>;
  release: Record<string, unknown>;
};

function buildFixture(entries?: ZipEntryInput[], contentVersionValue = contentVersion): Fixture {
  const zip = buildZip(
    entries ?? [
      { name: "manifest.json", data: Buffer.from(JSON.stringify({ version: contentVersionValue })) },
      {
        name: "sprites/mika.png",
        data: Buffer.concat([Buffer.from("PNGDATA"), randomBytes(32)]),
        method: 8,
      },
    ],
  );
  const zipSha256 = sha256(zip);
  const key = randomBytes(32);
  const cipher = encryptZip(zip, zipSha256, key);
  const cipherSha256 = sha256(cipher);
  return {
    zip,
    zipSha256,
    keyBase64: key.toString("base64"),
    cipher,
    cipherSha256,
    manifest: {
      format: "ataraxia-zip-v1",
      assetId,
      contentVersion: contentVersionValue,
      zipSha256,
      zipBytes: zip.byteLength,
      sha256: cipherSha256,
      bytes: cipher.byteLength,
      url: `${archiveOrigin}/${cipherSha256}.zip.enc`,
    },
    release: {
      asset_id: assetId,
      content_version: contentVersionValue,
      pack_schema_version: 1,
      min_app_version_code: 42,
      qa_notes: "Tested",
      rights_source: "Studio",
      archive_path: `/v1/store/assets/${assetId}/releases/${contentVersionValue}/archive`,
      archive_bytes: zip.byteLength,
      expanded_bytes: 4096,
      sha256: zipSha256,
      status: "draft",
      created_at: timestamp,
    },
  };
}

const calls: RecordedCall[] = [];
let current: Fixture;
let manifestOverride: Record<string, unknown> | null = null;
let archiveResponse: () => Response = () =>
  new Response(new Uint8Array(current.cipher), { status: 200 });
let unlockResponse: () => Response = () =>
  Response.json({ sha256: current.cipherSha256, key: current.keyBase64 });
let releaseOverride: Record<string, unknown> | null = null;
let app: AppLike;

function respondJson(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function archiveCalls() {
  return calls.filter((call) => call.url.startsWith(archiveOrigin));
}

function gatewayCalls(pathPart: string) {
  return calls.filter((call) => call.url.includes("/internal/admin/ataraxia") && call.url.includes(pathPart));
}

const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  calls.push({
    url: url.toString(),
    method: init?.method ?? "GET",
    headers: new Headers(init?.headers),
    body: typeof init?.body === "string" ? init.body : null,
    redirect: init?.redirect,
  });

  if (url.origin === "http://gateway.test") {
    if (url.pathname === "/internal/admin/ataraxia/releases") {
      return respondJson({
        items: [releaseOverride ?? current.release],
        nextCursor: null,
      });
    }
    if (
      url.pathname ===
      `/internal/admin/ataraxia/assets/${assetId}/releases/${contentVersion}/delivery`
    ) {
      return respondJson(manifestOverride ?? current.manifest);
    }
    if (
      url.pathname ===
      `/internal/admin/ataraxia/assets/${assetId}/releases/${contentVersion}/delivery/unlock`
    ) {
      return unlockResponse();
    }
    return respondJson({ code: "NOT_FOUND", message: "not found" }, 404);
  }

  if (url.origin === archiveOrigin) {
    return archiveResponse();
  }

  throw new Error("Unexpected fetch to " + url.origin);
};

async function verifyRequest(version = contentVersion) {
  return app.request(
    `${baseUrl}/assets/${assetId}/releases/${version}/verify`,
    { method: "POST", headers: { "X-Request-Id": "delivery-test" } },
  );
}

beforeAll(async () => {
  process.env.ATARAXIA_ARCHIVE_ORIGIN = archiveOrigin;
  process.env.ATARAXIA_ARCHIVE_CACHE_DIR = await mkdtemp(join(tmpdir(), "ataraxia-archive-"));
  delete process.env.ATARAXIA_OPERATOR_ROLES;
  vi.stubGlobal("fetch", fakeFetch);
  ({ app } = await import("./app.js"));
});

beforeEach(() => {
  calls.length = 0;
  manifestOverride = null;
  releaseOverride = null;
  current = buildFixture();
  archiveResponse = () => new Response(new Uint8Array(current.cipher), { status: 200 });
  unlockResponse = () => Response.json({ sha256: current.cipherSha256, key: current.keyBase64 });
});

afterAll(async () => {
  vi.unstubAllGlobals();
  const cacheDir = process.env.ATARAXIA_ARCHIVE_CACHE_DIR;
  delete process.env.ATARAXIA_ARCHIVE_ORIGIN;
  delete process.env.ATARAXIA_ARCHIVE_CACHE_DIR;
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

describe("encrypted release ZIP verification", () => {
  it("fetches once, verifies, decrypts, validates the ZIP and returns only a summary", async () => {
    const response = await verifyRequest();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      assetId,
      contentVersion,
      format: "ataraxia-zip-v1",
      sha256: current.zipSha256,
      encryptedSha256: current.cipherSha256,
      zipBytes: current.zip.byteLength,
      encryptedBytes: current.cipher.byteLength,
      entryCount: 2,
      cacheHit: false,
      verifyCount: 1,
    });
    expect(typeof body.expandedBytes).toBe("number");
    expect(body.expandedBytes as number).toBeGreaterThan(0);
    expect(body.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(JSON.stringify(body)).not.toContain(current.keyBase64);
    expect(JSON.stringify(body)).not.toContain("manifest.json");
    expect(JSON.stringify(body)).not.toContain("PNGDATA");

    expect(archiveCalls()).toHaveLength(1);
    const archiveCall = archiveCalls()[0]!;
    expect(archiveCall.method).toBe("GET");
    expect(archiveCall.redirect).toBe("manual");
    expect(archiveCall.headers.get("authorization")).toBeNull();
    expect(archiveCall.headers.get("cookie")).toBeNull();
    expect(archiveCall.headers.get("x-admin-actor")).toBeNull();

    const unlockCall = gatewayCalls("/delivery/unlock")[0]!;
    expect(unlockCall.method).toBe("POST");
    expect(unlockCall.headers.get("cache-control")).toBe("no-store");
    expect(unlockCall.body).toBeNull();
    expect(unlockCall.headers.get("authorization")).toBe("Bearer test-secret");
    expect(unlockCall.headers.get("x-admin-actor")).toBe("operator@test.local");

    const releasesCall = calls.find((call) => call.url.includes("/releases?"));
    expect(releasesCall?.url).toContain("asset_id=" + assetId);

    const cacheDir = process.env.ATARAXIA_ARCHIVE_CACHE_DIR!;
    const cacheStat = await stat(join(cacheDir, current.cipherSha256 + ".zip.enc"));
    expect(cacheStat.mode & 0o777).toBe(0o600);
    const dirStat = await stat(cacheDir);
    expect(dirStat.mode & 0o777).toBe(0o700);
  });

  it("reuses the cached ciphertext on later opens, rechecks its hash and unlocks again", async () => {
    const first = await verifyRequest();
    expect(first.status).toBe(200);
    expect(((await first.json()) as { cacheHit: boolean }).cacheHit).toBe(false);
    expect(archiveCalls()).toHaveLength(1);

    const second = await verifyRequest();
    expect(second.status).toBe(200);
    const summary = (await second.json()) as { cacheHit: boolean; verifyCount: number };
    expect(summary.cacheHit).toBe(true);
    expect(summary.verifyCount).toBe(2);
    expect(archiveCalls()).toHaveLength(1);
    expect(gatewayCalls("/delivery/unlock")).toHaveLength(2);
    expect(gatewayCalls("/delivery/unlock").every((call) => call.headers.get("cache-control") === "no-store")).toBe(true);
  });

  it("coalesces concurrent opens into one ciphertext fetch", async () => {
    const [a, b] = await Promise.all([verifyRequest(), verifyRequest()]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(archiveCalls()).toHaveLength(1);
  });

  it("handles archives larger than one 1 MiB chunk", async () => {
    current = buildFixture([
      { name: "big.bin", data: randomBytes(1_200_000) },
      { name: "nested/info.txt", data: Buffer.from("ok"), method: 8 },
    ]);
    const response = await verifyRequest();
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.zipBytes).toBe(current.zip.byteLength);
    expect(body.encryptedBytes).toBe(current.cipher.byteLength);
    expect(body.entryCount).toBe(2);
    expect(body.expandedBytes).toBe(1_200_002);
  });

  it("rejects a manifest digest that does not match the release record", async () => {
    releaseOverride = { ...current.release, sha256: "b".repeat(64) };
    const response = await verifyRequest();
    expect(response.status).toBe(502);
    expect((await response.json()) as { code: string }).toMatchObject({
      code: "CONTRACT_MISMATCH",
    });
    expect(archiveCalls()).toHaveLength(0);
    expect(gatewayCalls("/delivery/unlock")).toHaveLength(0);
  });

  it("rejects a manifest with a wrong encrypted-size formula", async () => {
    manifestOverride = { ...current.manifest, bytes: current.cipher.byteLength + 1 };
    const response = await verifyRequest();
    expect(response.status).toBe(502);
    expect((await response.json()) as { code: string }).toMatchObject({
      code: "CONTRACT_MISMATCH",
    });
    expect(archiveCalls()).toHaveLength(0);
  });

  it("rejects an archive URL outside the configured trusted origin", async () => {
    const evilSha = current.cipherSha256;
    manifestOverride = {
      ...current.manifest,
      url: `https://evil.test/${evilSha}.zip.enc`,
    };
    const response = await verifyRequest();
    expect(response.status).toBe(502);
    expect((await response.json()) as { code: string }).toMatchObject({
      code: "ARCHIVE_URL_REJECTED",
    });
    expect(archiveCalls()).toHaveLength(0);
  });

  it("rejects redirects from the archive origin", async () => {
    archiveResponse = () =>
      new Response(null, {
        status: 302,
        headers: { Location: `https://evil.test/${current.cipherSha256}.zip.enc` },
      });
    const response = await verifyRequest();
    expect(response.status).toBe(502);
    expect((await response.json()) as { code: string }).toMatchObject({
      code: "ARCHIVE_REDIRECT_REJECTED",
    });
    expect(archiveCalls()).toHaveLength(1);
    await expect(
      stat(join(process.env.ATARAXIA_ARCHIVE_CACHE_DIR!, current.cipherSha256 + ".zip.enc")),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("refuses a tampered ciphertext before caching it", async () => {
    const tampered = Buffer.from(current.cipher);
    tampered[0] = (tampered[0] ?? 0) ^ 0xff;
    archiveResponse = () => new Response(new Uint8Array(tampered), { status: 200 });
    const response = await verifyRequest();
    expect(response.status).toBe(502);
    expect((await response.json()) as { code: string }).toMatchObject({
      code: "ARCHIVE_INTEGRITY_FAILED",
    });
    expect(gatewayCalls("/delivery/unlock")).toHaveLength(0);
    await expect(
      stat(join(process.env.ATARAXIA_ARCHIVE_CACHE_DIR!, current.cipherSha256 + ".zip.enc")),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("refuses a wrong unlock key without leaking it", async () => {
    const wrongKey = randomBytes(32).toString("base64");
    unlockResponse = () => Response.json({ sha256: current.cipherSha256, key: wrongKey });
    const response = await verifyRequest();
    expect(response.status).toBe(502);
    const text = await response.text();
    expect(JSON.parse(text)).toMatchObject({ code: "ARCHIVE_INTEGRITY_FAILED" });
    expect(text).not.toContain(wrongKey);
    expect(text).not.toContain(current.keyBase64);
  });

  it("rejects a path traversal entry", async () => {
    current = buildFixture([{ name: "../escape.txt", data: Buffer.from("nope") }]);
    const response = await verifyRequest();
    expect(response.status).toBe(502);
    expect((await response.json()) as { code: string }).toMatchObject({
      code: "ARCHIVE_INVALID",
    });
  });

  it("rejects absolute paths and symlink entries", async () => {
    current = buildFixture([{ name: "/etc/passwd", data: Buffer.from("nope") }]);
    expect((await verifyRequest()).status).toBe(502);

    current = buildFixture([
      { name: "link", data: Buffer.from("/etc/passwd"), externalAttributes: (0o120777 << 16) >>> 0 },
    ]);
    const response = await verifyRequest();
    expect(response.status).toBe(502);
    expect((await response.json()) as { code: string }).toMatchObject({
      code: "ARCHIVE_INVALID",
    });
  });

  it("rejects an entry above the expanded size limit", async () => {
    current = buildFixture([
      {
        name: "bomb.bin",
        data: Buffer.from([0]),
        method: 8,
        declaredUncompressed: 128 * 1024 * 1024 + 1,
      },
    ]);
    const response = await verifyRequest();
    expect(response.status).toBe(502);
    expect((await response.json()) as { code: string }).toMatchObject({
      code: "ARCHIVE_INVALID",
    });
  });

  it("rejects a release that is not present", async () => {
    releaseOverride = {
      ...current.release,
      asset_id: "avatar.other",
    };
    const response = await verifyRequest();
    expect(response.status).toBe(404);
    expect((await response.json()) as { code: string }).toMatchObject({
      code: "NOT_FOUND",
    });
    expect(archiveCalls()).toHaveLength(0);
  });
});
