import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";
import type { Actor } from "../types.js";

export type AdminRequestInit = {
  method?: string;
  body?: unknown;
  requestId?: string;
};

type AdminUploadInit = {
  body: FormData | ReadableStream<Uint8Array>;
  contentType?: string;
  contentLength?: string;
  requestId: string;
};

export async function adminFetch(
  path: string,
  actor: Actor,
  init: AdminRequestInit = {},
): Promise<unknown> {
  const headers = new Headers();
  if (init.body !== undefined) headers.set("Content-Type", "application/json");

  return requestAdmin(path, actor, init.requestId, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(10_000),
  });
}

export async function adminUpload(path: string, actor: Actor, init: AdminUploadInit) {
  const headers = new Headers();
  // For FormData, fetch generates a boundary. Forward the original boundary
  // and length only when passing the incoming stream through unchanged.
  if (init.body instanceof ReadableStream) {
    if (init.contentType) headers.set("Content-Type", init.contentType);
    if (init.contentLength) headers.set("Content-Length", init.contentLength);
  }

  return requestAdmin(path, actor, init.requestId, {
    method: "POST",
    headers,
    body: init.body,
    duplex: "half",
    signal: AbortSignal.timeout(120_000),
  });
}

async function requestAdmin(
  path: string,
  actor: Actor,
  requestId: string | undefined,
  init: RequestInit & { headers: Headers; duplex?: "half" },
): Promise<unknown> {
  if (!config.adminApiSecret) {
    throw new HttpError(
      503,
      "LIVE_NOT_CONFIGURED",
      "ADMIN_API_SECRET is not configured.",
    );
  }

  init.headers.set("Accept", "application/json");
  init.headers.set("Authorization", "Bearer " + config.adminApiSecret);
  init.headers.set("X-Admin-Actor", actor.email);
  init.headers.set("User-Agent", "memechat-backoffice-bff/" + config.version);
  if (requestId) init.headers.set("X-Request-Id", requestId);

  let response: Response;
  let text: string;
  try {
    response = await fetch(config.adminApiBaseUrl + path, init);
    text = await response.text();
  } catch (error) {
    if (init.signal?.aborted || (error instanceof Error && error.name === "TimeoutError")) {
      throw new HttpError(504, "TIMEOUT", "The gateway admin API timed out.");
    }
    throw new HttpError(502, "UPSTREAM_ERROR", "The gateway admin API is unreachable.");
  }

  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      // A successful response must be JSON. An error from an unknown route may
      // be plain text, so preserve its status for the browser to interpret.
      if (response.ok) {
        throw new HttpError(
          502,
          "CONTRACT_MISMATCH",
          "The gateway returned a non-JSON response.",
        );
      }
    }
  }

  if (!response.ok) {
    const record =
      body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const code = typeof record.code === "string" ? record.code : "UPSTREAM_ERROR";
    const fallbackMessage = text.trim().slice(0, 200);
    const message =
      typeof record.message === "string"
        ? record.message
        : fallbackMessage || "The gateway admin API returned an error.";
    throw new HttpError(response.status, code, message);
  }

  return body;
}
