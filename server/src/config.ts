import { resolve } from "node:path";
import { z } from "zod";

import { parseOperatorRoles } from "./auth/roles.js";

function parseArchiveOrigin(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error(
      "ATARAXIA_ARCHIVE_ORIGIN must be an HTTPS origin such as https://archive.example.com.",
    );
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.search !== "" ||
    parsed.hash !== "" ||
    (parsed.pathname !== "/" && parsed.pathname !== "")
  ) {
    throw new Error("ATARAXIA_ARCHIVE_ORIGIN must be an exact HTTPS origin without a path.");
  }
  return parsed.origin;
}

const rawSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(["development", "staging", "production"]).optional(),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().positive().default(8787),
  APP_ORIGIN: z.string().default("http://127.0.0.1:5173"),
  ADMIN_API_BASE_URL: z.string().default("http://127.0.0.1:8080"),
  ADMIN_API_SECRET: z.string().optional(),
  CF_ACCESS_TEAM_DOMAIN: z.string().default("rough-water-d6a6.cloudflareaccess.com"),
  CF_ACCESS_AUD: z.string().optional(),
  DEV_ACTOR_EMAIL: z.string().email().optional(),
  VITE_DEV_AUTH_EMAIL: z.string().email().optional(),
  ATARAXIA_OPERATOR_ROLES: z.string().optional(),
  ATARAXIA_ARCHIVE_ORIGIN: z.string().optional(),
  ATARAXIA_ARCHIVE_CACHE_DIR: z.string().default("server/data/ataraxia-archive-cache"),
  STATIC_DIR: z.string().default("dist"),
  APP_VERSION: z.string().default("0.1.0"),
  APP_COMMIT: z.string().optional(),
});

const raw = rawSchema.parse(process.env);
const nodeEnv = raw.NODE_ENV;
const environment: "development" | "staging" | "production" =
  raw.APP_ENV ?? (nodeEnv === "production" ? "production" : "development");
// The console is live-only. There is no in-memory admin store: every read
// and mutation goes to the gateway's /internal/admin API.
const adminApiMode = "live" as const;

if (!raw.ADMIN_API_SECRET) {
  throw new Error(
    "ADMIN_API_SECRET is required; the backoffice is live-only (no mock store)",
  );
}
if (nodeEnv === "production" && !raw.CF_ACCESS_AUD) {
  throw new Error("CF_ACCESS_AUD is required in production");
}

export const config = {
  nodeEnv,
  environment,
  isProduction: nodeEnv === "production",
  host: raw.HOST,
  port: raw.PORT,
  appOrigin: raw.APP_ORIGIN.replace(/\/$/, ""),
  adminApiMode,
  adminApiBaseUrl: raw.ADMIN_API_BASE_URL.replace(/\/$/, ""),
  adminApiSecret: raw.ADMIN_API_SECRET ?? "",
  cfAccessTeamDomain: raw.CF_ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, "").replace(/\/$/, ""),
  cfAccessAud: raw.CF_ACCESS_AUD ?? "",
  devActorEmail:
    raw.DEV_ACTOR_EMAIL ?? raw.VITE_DEV_AUTH_EMAIL ?? "operator@dream-team.works",
  ataraxiaOperatorRoles: parseOperatorRoles(raw.ATARAXIA_OPERATOR_ROLES),
  ataraxiaArchiveOrigin: parseArchiveOrigin(raw.ATARAXIA_ARCHIVE_ORIGIN),
  ataraxiaArchiveCacheDir: resolve(raw.ATARAXIA_ARCHIVE_CACHE_DIR),
  staticDir: raw.STATIC_DIR,
  version: raw.APP_VERSION,
  commit: raw.APP_COMMIT,
} as const;

export type Config = typeof config;
