import { appClientKeyRotationConflictSchema } from "../../../shared/admin-api/app-clients.js";

import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";
import type { Actor } from "../types.js";

export type AdminRequestInit = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  requestId?: string;
};

type AdminUploadInit = {
  body: FormData | ReadableStream<Uint8Array> | Uint8Array;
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
  for (const [name, value] of Object.entries(init.headers ?? {})) {
    headers.set(name, value);
  }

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
  // and length only when passing bytes or the incoming stream unchanged.
  if (!(init.body instanceof FormData)) {
    if (init.contentType) headers.set("Content-Type", init.contentType);
    if (init.contentLength) headers.set("Content-Length", init.contentLength);
  }
  const streaming = init.body instanceof ReadableStream;

  return requestAdmin(path, actor, init.requestId, {
    method: "POST",
    headers,
    body: init.body as RequestInit["body"],
    ...(streaming ? { duplex: "half" as const } : {}),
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
  init.headers.set("X-Admin-Roles", actor.roles.join(","));
  init.headers.set("User-Agent", "memechat-backoffice-bff/" + config.version);
  if (requestId) init.headers.set("X-Request-Id", requestId);

  let response: Response;
  let text: string;
  try {
    response = await fetch(config.adminApiBaseUrl + path, { ...init, redirect: "error" });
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
    if (path.endsWith("/delivery/unlock")) {
      throw new HttpError(response.status, "UNLOCK_FAILED", "Gateway declined the archive unlock.");
    }
    const record =
      body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const code = typeof record.code === "string" ? record.code : "UPSTREAM_ERROR";
    const fallbackMessage = text.trim().slice(0, 200);
    const message =
      typeof record.message === "string"
        ? record.message
        : fallbackMessage || "The gateway admin API returned an error.";
    if (response.status === 409 && code === "KEY_ROTATION_CONFLICT") {
      const conflict = appClientKeyRotationConflictSchema.safeParse(record.details);
      if (conflict.success) throw new HttpError(response.status, code, message, conflict.data);
    }
    throw new HttpError(response.status, code, message);
  }

  return body;
}
