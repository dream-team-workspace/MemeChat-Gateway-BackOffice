import { createDecipheriv, createHash, randomUUID } from "node:crypto";
import { chmod, mkdir, open, readFile, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import yauzl from "yauzl";

import {
  ataraxiaArchiveChunkBytes,
  ataraxiaEncryptedArchiveBytes,
  ataraxiaMaxZipBytes,
  type AtaraxiaDeliveryManifest,
  type AtaraxiaReleaseVerification,
} from "../../../shared/admin-api/index.js";
import { HttpError } from "./errors.js";

const FRAME_NONCE_BYTES = 12;
const FRAME_TAG_BYTES = 16;
const FRAME_OVERHEAD_BYTES = FRAME_NONCE_BYTES + FRAME_TAG_BYTES;
const MAX_ARCHIVE_ENTRIES = 2048;
const MAX_ENTRY_BYTES = 128 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 256 * 1024 * 1024;
const MAX_ENTRY_PATH_LENGTH = 512;
const MAX_COMPRESSION_RATIO = 200;
const RATIO_CHECK_MIN_BYTES = 64 * 1024;
const ARCHIVE_TIMEOUT_MS = 60_000;

/** In-process verification tally per ciphertext digest (never persisted). */
const ciphertextVerifications = new Map<string, number>();
const inFlightDownloads = new Map<string, Promise<Buffer>>();

function contractError(message = "The archive delivery contract is invalid.") {
  return new HttpError(502, "CONTRACT_MISMATCH", message);
}

function integrityError(message = "The release archive failed integrity verification.") {
  return new HttpError(502, "ARCHIVE_INTEGRITY_FAILED", message);
}

function invalidZipError() {
  return new HttpError(502, "ARCHIVE_INVALID", "The release archive is not a valid ZIP package.");
}

function sha256Hex(data: Uint8Array) {
  return createHash("sha256").update(data).digest("hex");
}

function recordCiphertextVerification(sha256: string) {
  const next = (ciphertextVerifications.get(sha256) ?? 0) + 1;
  ciphertextVerifications.set(sha256, next);
  return next;
}

function errorCode(error: unknown) {
  return error && typeof error === "object" && "code" in error
    ? String((error as { code?: unknown }).code)
    : undefined;
}

function archiveCachePath(cacheDir: string, sha256: string) {
  return join(cacheDir, sha256 + ".zip.enc");
}

export function assertArchiveUrl(url: string, sha256: string, allowedOrigin: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw contractError("The delivery archive URL is invalid.");
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.search !== "" ||
    parsed.hash !== "" ||
    parsed.origin !== allowedOrigin ||
    parsed.pathname !== "/" + sha256 + ".zip.enc"
  ) {
    throw new HttpError(
      502,
      "ARCHIVE_URL_REJECTED",
      "The release archive URL is not on the configured trusted origin.",
    );
  }
  return parsed;
}

export function parseUnlockKey(keyBase64: string) {
  if (!/^[A-Za-z0-9+/]{43}=$/.test(keyBase64)) {
    throw contractError("The unlock response key is invalid.");
  }
  const key = Buffer.from(keyBase64, "base64");
  if (key.byteLength !== 32 || key.toString("base64") !== keyBase64) {
    throw contractError("The unlock response key is invalid.");
  }
  return key;
}

/** Verifies frame length, GCM authentication tags, AAD and the plaintext ZIP digest. */
export function decryptReleaseArchive(input: {
  encrypted: Buffer;
  zipBytes: number;
  zipSha256: string;
  key: Buffer;
}): Buffer {
  const { encrypted, zipBytes, zipSha256, key } = input;
  if (encrypted.byteLength !== ataraxiaEncryptedArchiveBytes(zipBytes)) {
    throw integrityError("The release archive length does not match the delivery manifest.");
  }
  if (key.byteLength !== 32) {
    throw contractError("The unlock key is invalid.");
  }

  const output = Buffer.alloc(zipBytes);
  let cipherOffset = 0;
  let plainOffset = 0;
  const chunkCount = Math.ceil(zipBytes / ataraxiaArchiveChunkBytes);

  for (let index = 0; index < chunkCount; index += 1) {
    const plainLength = Math.min(ataraxiaArchiveChunkBytes, zipBytes - plainOffset);
    const frameLength = FRAME_OVERHEAD_BYTES + plainLength;
    if (cipherOffset + frameLength > encrypted.byteLength) {
      throw integrityError("The release archive frames are incomplete.");
    }
    const nonce = encrypted.subarray(cipherOffset, cipherOffset + FRAME_NONCE_BYTES);
    const ciphertext = encrypted.subarray(
      cipherOffset + FRAME_NONCE_BYTES,
      cipherOffset + FRAME_NONCE_BYTES + plainLength,
    );
    const tag = encrypted.subarray(
      cipherOffset + FRAME_NONCE_BYTES + plainLength,
      cipherOffset + frameLength,
    );
    const aad = Buffer.from(
      `ataraxia-zip-v1:${zipSha256}:${index}:${plainLength}`,
      "utf8",
    );

    let chunk: Buffer;
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, nonce, { authTagLength: 16 });
      decipher.setAAD(aad);
      decipher.setAuthTag(tag);
      chunk = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    } catch {
      throw integrityError("The release archive could not be decrypted.");
    }
    if (chunk.byteLength !== plainLength || plainOffset + plainLength > zipBytes) {
      throw integrityError("The release archive frame length does not match the manifest.");
    }
    chunk.copy(output, plainOffset);
    cipherOffset += frameLength;
    plainOffset += plainLength;
  }

  if (cipherOffset !== encrypted.byteLength || plainOffset !== zipBytes) {
    throw integrityError("The release archive length does not match the delivery manifest.");
  }
  if (sha256Hex(output) !== zipSha256) {
    throw integrityError("The decrypted release archive digest does not match the manifest.");
  }
  return output;
}

function hasControlCharacters(value: string) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

function classifyEntryPath(fileName: string): "file" | "directory" {
  if (
    typeof fileName !== "string" ||
    fileName.length === 0 ||
    fileName.length > MAX_ENTRY_PATH_LENGTH ||
    hasControlCharacters(fileName) ||
    fileName.includes("\\") ||
    fileName.startsWith("/") ||
    /^[A-Za-z]:/.test(fileName)
  ) {
    throw invalidZipError();
  }
  const isDirectory = fileName.endsWith("/");
  const trimmed = isDirectory ? fileName.slice(0, -1) : fileName;
  if (!trimmed) throw invalidZipError();
  const segments = trimmed.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    throw invalidZipError();
  }
  return isDirectory ? "directory" : "file";
}

function unixFileType(entry: yauzl.Entry) {
  return (entry.externalFileAttributes >>> 16) & 0o170000;
}

export type ZipInspection = {
  entryCount: number;
  expandedBytes: number;
};

/** Decompresses every entry in memory to enforce path, size and count limits. */
export async function inspectZipArchive(plaintext: Buffer): Promise<ZipInspection> {
  if (plaintext.byteLength === 0 || plaintext.byteLength > ataraxiaMaxZipBytes) {
    throw invalidZipError();
  }

  let zip: yauzl.ZipFile;
  try {
    zip = await yauzl.fromBufferPromise(plaintext, {
      lazyEntries: true,
      decodeStrings: true,
      validateEntrySizes: true,
      strictFileNames: true,
    });
  } catch {
    throw invalidZipError();
  }

  if (!zip.entryCount || zip.entryCount > MAX_ARCHIVE_ENTRIES) {
    throw invalidZipError();
  }

  const seenNames = new Set<string>();
  let fileCount = 0;
  let declaredExpanded = 0;
  let expandedBytes = 0;

  try {
    for await (const entry of zip.eachEntry()) {
      const kind = classifyEntryPath(entry.fileName);
      if (seenNames.has(entry.fileName)) throw invalidZipError();
      seenNames.add(entry.fileName);

      if (entry.isEncrypted()) throw invalidZipError();
      const fileType = unixFileType(entry);
      if (fileType !== 0 && fileType !== 0o100000 && fileType !== 0o040000) {
        throw invalidZipError();
      }
      if (kind === "directory") {
        if (entry.uncompressedSize !== 0) throw invalidZipError();
        continue;
      }
      if (!entry.canDecodeFileData()) throw invalidZipError();
      if (
        !Number.isSafeInteger(entry.uncompressedSize) ||
        !Number.isSafeInteger(entry.compressedSize) ||
        entry.uncompressedSize <= 0 ||
        entry.uncompressedSize > MAX_ENTRY_BYTES
      ) {
        throw invalidZipError();
      }
      if (
        entry.compressedSize === 0 ||
        (entry.uncompressedSize >= RATIO_CHECK_MIN_BYTES &&
          entry.uncompressedSize / entry.compressedSize > MAX_COMPRESSION_RATIO)
      ) {
        throw invalidZipError();
      }
      declaredExpanded += entry.uncompressedSize;
      if (declaredExpanded > MAX_EXPANDED_BYTES) throw invalidZipError();

      let actual = 0;
      let stream: NodeJS.ReadableStream;
      try {
        stream = await zip.openReadStreamPromise(entry);
      } catch {
        throw invalidZipError();
      }
      try {
        for await (const chunk of stream) {
          const bytes = chunk instanceof Uint8Array ? chunk : Buffer.from(String(chunk));
          actual += bytes.byteLength;
          if (
            actual > entry.uncompressedSize ||
            actual > MAX_ENTRY_BYTES ||
            expandedBytes + actual > MAX_EXPANDED_BYTES
          ) {
            throw invalidZipError();
          }
        }
      } catch (error) {
        if (error instanceof HttpError) throw error;
        throw invalidZipError();
      }
      if (actual !== entry.uncompressedSize) throw invalidZipError();
      expandedBytes += actual;
      fileCount += 1;
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw invalidZipError();
  }

  if (fileCount === 0) throw invalidZipError();
  return { entryCount: fileCount, expandedBytes };
}

async function removeCacheFile(path: string) {
  try {
    await rm(path, { force: true });
  } catch {
    // A stale cache entry that cannot be removed is retried on the next open.
  }
}

async function readValidCachedArchive(
  cacheDir: string,
  manifest: AtaraxiaDeliveryManifest,
): Promise<Buffer | null> {
  const path = archiveCachePath(cacheDir, manifest.sha256);
  let data: Buffer;
  try {
    const info = await stat(path);
    if (!info.isFile() || info.size !== manifest.bytes) {
      await removeCacheFile(path);
      return null;
    }
    data = await readFile(path);
  } catch (error) {
    if (errorCode(error) === "ENOENT") return null;
    throw error;
  }
  if (data.byteLength !== manifest.bytes || sha256Hex(data) !== manifest.sha256) {
    await removeCacheFile(path);
    return null;
  }
  return data;
}

async function writeCachedArchive(cacheDir: string, sha256: string, data: Buffer) {
  await mkdir(cacheDir, { recursive: true, mode: 0o700 });
  await chmod(cacheDir, 0o700).catch(() => undefined);
  const finalPath = archiveCachePath(cacheDir, sha256);
  const tempPath = join(cacheDir, `${sha256}.${process.pid}.${randomUUID()}.tmp`);
  const handle = await open(tempPath, "wx", 0o600);
  try {
    await handle.writeFile(data);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await rename(tempPath, finalPath);
  } catch (error) {
    await removeCacheFile(tempPath);
    throw error;
  }
  await chmod(finalPath, 0o600).catch(() => undefined);
}

async function fetchAndVerifyArchive(
  url: URL,
  manifest: AtaraxiaDeliveryManifest,
): Promise<Buffer> {
  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: "GET",
      redirect: "manual",
      headers: { Accept: "application/octet-stream" },
      cache: "no-store",
      signal: AbortSignal.timeout(ARCHIVE_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(502, "ARCHIVE_DOWNLOAD_FAILED", "The release archive could not be downloaded.");
  }

  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel().catch(() => undefined);
    throw new HttpError(
      502,
      "ARCHIVE_REDIRECT_REJECTED",
      "The release archive endpoint attempted a redirect.",
    );
  }
  if (response.status !== 200) {
    await response.body?.cancel().catch(() => undefined);
    throw new HttpError(502, "ARCHIVE_DOWNLOAD_FAILED", "The release archive could not be downloaded.");
  }

  const contentLength = response.headers.get("Content-Length");
  if (contentLength !== null && Number(contentLength) !== manifest.bytes) {
    await response.body?.cancel().catch(() => undefined);
    throw integrityError("The release archive length does not match the delivery manifest.");
  }

  const body = response.body;
  if (!body) {
    throw new HttpError(502, "ARCHIVE_DOWNLOAD_FAILED", "The release archive response was empty.");
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > manifest.bytes) {
        await reader.cancel().catch(() => undefined);
        throw integrityError("The release archive length does not match the delivery manifest.");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, "ARCHIVE_DOWNLOAD_FAILED", "The release archive could not be downloaded.");
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The reader may already be released after cancellation.
    }
  }

  if (total !== manifest.bytes) {
    throw integrityError("The release archive length does not match the delivery manifest.");
  }
  const data = Buffer.concat(
    chunks.map((chunk) => Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)),
    total,
  );
  if (sha256Hex(data) !== manifest.sha256) {
    throw integrityError("The release archive digest does not match the delivery manifest.");
  }
  return data;
}

async function loadEncryptedArchive(input: {
  cacheDir: string;
  url: URL;
  manifest: AtaraxiaDeliveryManifest;
}): Promise<{ data: Buffer; cacheHit: boolean; verifyCount: number }> {
  const { cacheDir, url, manifest } = input;
  const cached = await readValidCachedArchive(cacheDir, manifest);
  if (cached) {
    return {
      data: cached,
      cacheHit: true,
      verifyCount: recordCiphertextVerification(manifest.sha256),
    };
  }

  const pending = inFlightDownloads.get(manifest.sha256);
  if (pending) {
    try {
      await pending;
    } catch {
      // The prior attempt failed; this caller makes its own single attempt.
    }
    const afterWait = await readValidCachedArchive(cacheDir, manifest);
    if (afterWait) {
      return {
        data: afterWait,
        cacheHit: true,
        verifyCount: recordCiphertextVerification(manifest.sha256),
      };
    }
  }

  const download = (async () => {
    const data = await fetchAndVerifyArchive(url, manifest);
    await writeCachedArchive(cacheDir, manifest.sha256, data);
    return data;
  })();
  inFlightDownloads.set(manifest.sha256, download);
  try {
    const data = await download;
    return {
      data,
      cacheHit: false,
      verifyCount: recordCiphertextVerification(manifest.sha256),
    };
  } finally {
    if (inFlightDownloads.get(manifest.sha256) === download) {
      inFlightDownloads.delete(manifest.sha256);
    }
  }
}

export type VerifyReleaseArchiveInput = {
  manifest: AtaraxiaDeliveryManifest;
  releaseSha256: string;
  allowedOrigin: string;
  cacheDir: string;
  unlock: (sha256: string) => Promise<string>;
};

/**
 * Opens an encrypted release archive: validates the contract, reuses or
 * fetches the encrypted cache, requests a fresh per-archive key, verifies both
 * digests, and validates/decompresses the ZIP in memory. Only a summary is
 * returned; keys and entry data never leave this function.
 */
export async function verifyReleaseArchive(
  input: VerifyReleaseArchiveInput,
): Promise<AtaraxiaReleaseVerification> {
  const { manifest, releaseSha256, allowedOrigin, cacheDir } = input;
  if (manifest.zipSha256 !== releaseSha256) {
    throw contractError("The delivery manifest digest does not match the release record.");
  }
  const url = assertArchiveUrl(manifest.url, manifest.sha256, allowedOrigin);
  const stored = await loadEncryptedArchive({ cacheDir, url, manifest });

  const key = parseUnlockKey(await input.unlock(manifest.sha256));
  try {
    const plaintext = decryptReleaseArchive({
      encrypted: stored.data,
      zipBytes: manifest.zipBytes,
      zipSha256: manifest.zipSha256,
      key,
    });
    const inspection = await inspectZipArchive(plaintext);
    return {
      assetId: manifest.assetId,
      contentVersion: manifest.contentVersion,
      format: manifest.format,
      sha256: manifest.zipSha256,
      encryptedSha256: manifest.sha256,
      zipBytes: manifest.zipBytes,
      encryptedBytes: manifest.bytes,
      entryCount: inspection.entryCount,
      expandedBytes: inspection.expandedBytes,
      cacheHit: stored.cacheHit,
      verifyCount: stored.verifyCount,
      verifiedAt: new Date().toISOString(),
    };
  } finally {
    key.fill(0);
  }
}
