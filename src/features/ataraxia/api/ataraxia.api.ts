import { z } from "zod";

import {
  ataraxiaAnalyticsSchema,
  ataraxiaAssetPageSchema,
  ataraxiaAssetSchema,
  ataraxiaAuditPageSchema,
  ataraxiaBuildAcceptedSchema,
  ataraxiaBuildSchema,
  ataraxiaCustomerLibrarySchema,
  ataraxiaCustomerPageSchema,
  ataraxiaHealthSchema,
  ataraxiaOfferPageSchema,
  ataraxiaOfferSchema,
  ataraxiaPreviewSchema,
  ataraxiaReleasePageSchema,
  ataraxiaReleaseSchema,
  ataraxiaReleaseVerificationSchema,
  ataraxiaRevisionPageSchema,
  ataraxiaRevisionSchema,
  ataraxiaSessionPageSchema,
  ataraxiaSourcePageSchema,
  type AtaraxiaAnalyticsQuery,
  type AtaraxiaAssetAvailability,
  type AtaraxiaCreateAssetInput,
  type AtaraxiaCreateBuildInput,
  type AtaraxiaCreateOfferInput,
  type AtaraxiaCustomerGrantInput,
  type AtaraxiaOfferCategory,
  type AtaraxiaPublishInput,
  type AtaraxiaReleaseMetadata,
  type AtaraxiaRollbackInput,
  type AtaraxiaSessionRevokeInput,
  type AtaraxiaSlot,
  type AtaraxiaUpdateAssetInput,
  type AtaraxiaUpdateOfferInput,
} from "@shared/admin-api";

import { apiRequest } from "@/platform/api/client";

const basePath = "/api/admin/ataraxia";
const assetPath = (id: string) => basePath + "/assets/" + encodeURIComponent(id);
const offerPath = (id: string) => basePath + "/offers/" + encodeURIComponent(id);
const customerPath = (id: string) => basePath + "/customers/" + encodeURIComponent(id);

type PageFilters = { cursor?: string };
export type AssetFilters = PageFilters & {
  slot?: AtaraxiaSlot;
  availability?: AtaraxiaAssetAvailability;
};
type ReleaseFilters = PageFilters & { assetId?: string };
type OfferFilters = PageFilters & { offerCategory?: AtaraxiaOfferCategory };
type CustomerFilters = PageFilters & { query?: string };
type AnalyticsFilters = Pick<AtaraxiaAnalyticsQuery, "from" | "to"> & {
  release?: string;
  renderer?: string;
  outcome?: string;
};

function listPath(path: string, filters: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  return basePath + path + (query.size ? "?" + query : "");
}

function json(method: "POST" | "PUT", input: unknown): RequestInit {
  return { method, body: JSON.stringify(input) };
}

export const ataraxiaApi = {
  health: () => apiRequest(basePath + "/health", ataraxiaHealthSchema),
  assets: (filters: AssetFilters) =>
    apiRequest(listPath("/assets", filters), ataraxiaAssetPageSchema),
  createAsset: (input: AtaraxiaCreateAssetInput) =>
    apiRequest(basePath + "/assets", ataraxiaAssetSchema, json("POST", input)),
  updateAsset: (id: string, input: AtaraxiaUpdateAssetInput) =>
    apiRequest(assetPath(id), ataraxiaAssetSchema, json("PUT", input)),
  withdrawAsset: (id: string) =>
    apiRequest(assetPath(id) + "/withdraw", ataraxiaAssetSchema, { method: "POST" }),
  uploadPreview: ({ mediaId, file }: { mediaId: string; file: File }) =>
    apiRequest(basePath + "/previews/" + encodeURIComponent(mediaId), ataraxiaPreviewSchema, {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    }),
  releases: (filters: ReleaseFilters) =>
    apiRequest(listPath("/releases", filters), ataraxiaReleasePageSchema),
  uploadRelease: ({ assetId, file, metadata }: {
    assetId: string;
    file: File;
    metadata: AtaraxiaReleaseMetadata;
  }) => {
    const body = new FormData();
    body.set("archive", file);
    body.set("content_version", String(metadata.contentVersion));
    body.set("pack_schema_version", String(metadata.packSchemaVersion));
    body.set("min_app_version_code", String(metadata.minAppVersionCode));
    body.set("qa_notes", metadata.qaNotes);
    body.set("rights_source", metadata.rightsSource);
    return apiRequest(assetPath(assetId) + "/releases", ataraxiaReleaseSchema, {
      method: "POST",
      body,
    });
  },
  verifyRelease: (assetId: string, contentVersion: number) =>
    apiRequest(
      assetPath(assetId) + "/releases/" + contentVersion + "/verify",
      ataraxiaReleaseVerificationSchema,
      { method: "POST" },
    ),
  offers: (filters: OfferFilters) =>
    apiRequest(listPath("/offers", filters), ataraxiaOfferPageSchema),
  createOffer: (input: AtaraxiaCreateOfferInput) =>
    apiRequest(basePath + "/offers", ataraxiaOfferSchema, json("POST", input)),
  updateOffer: (id: string, input: AtaraxiaUpdateOfferInput) =>
    apiRequest(offerPath(id), ataraxiaOfferSchema, json("PUT", input)),
  delistOffer: (id: string) =>
    apiRequest(offerPath(id) + "/delist", ataraxiaOfferSchema, { method: "POST" }),
  revisions: (filters: PageFilters) =>
    apiRequest(listPath("/revisions", filters), ataraxiaRevisionPageSchema),
  publish: (input: AtaraxiaPublishInput) =>
    apiRequest(basePath + "/publish", ataraxiaRevisionSchema, json("POST", input)),
  rollback: (input: AtaraxiaRollbackInput) =>
    apiRequest(basePath + "/rollback", ataraxiaRevisionSchema, json("POST", input)),
  customers: (filters: CustomerFilters) =>
    apiRequest(listPath("/customers", filters), ataraxiaCustomerPageSchema),
  library: (id: string) =>
    apiRequest(customerPath(id) + "/library", ataraxiaCustomerLibrarySchema),
  refreshLibrary: (id: string) =>
    apiRequest(customerPath(id) + "/refresh", ataraxiaCustomerLibrarySchema, { method: "POST" }),
  changeGrant: (id: string, input: AtaraxiaCustomerGrantInput) =>
    apiRequest(customerPath(id) + "/grants", ataraxiaCustomerLibrarySchema, json("POST", input)),
  audit: (filters: PageFilters) =>
    apiRequest(listPath("/audit", filters), ataraxiaAuditPageSchema),
  sources: (filters: PageFilters) =>
    apiRequest(listPath("/sources", filters), ataraxiaSourcePageSchema),
  startBuild: (assetId: string, input: AtaraxiaCreateBuildInput) =>
    apiRequest(assetPath(assetId) + "/builds", ataraxiaBuildAcceptedSchema, json("POST", input)),
  build: (buildId: string) =>
    apiRequest(basePath + "/builds/" + encodeURIComponent(buildId), ataraxiaBuildSchema),
  sessions: (id: string, filters: PageFilters) =>
    apiRequest(
      listPath("/customers/" + encodeURIComponent(id) + "/sessions", filters),
      ataraxiaSessionPageSchema,
    ),
  revokeSession: (ref: string, input: AtaraxiaSessionRevokeInput) =>
    apiRequest(
      basePath + "/sessions/" + encodeURIComponent(ref) + "/revoke",
      z.null(),
      json("POST", input),
    ),
  analytics: (filters: AnalyticsFilters) => {
    const query = new URLSearchParams({
      from: filters.from,
      to: filters.to,
      interval: "day",
    });
    for (const key of ["release", "renderer", "outcome"] as const) {
      const value = filters[key];
      if (value) query.set(key, value);
    }
    return apiRequest(basePath + "/analytics?" + query, ataraxiaAnalyticsSchema);
  },
};

export const ataraxiaKeys = {
  health: ["ataraxia", "health"] as const,
  assets: ["ataraxia", "assets"] as const,
  releases: ["ataraxia", "releases"] as const,
  offers: ["ataraxia", "offers"] as const,
  revisions: ["ataraxia", "revisions"] as const,
  customers: ["ataraxia", "customers"] as const,
  libraries: ["ataraxia", "libraries"] as const,
  library: (id: string) => ["ataraxia", "libraries", id] as const,
  sessions: (id: string) => ["ataraxia", "sessions", id] as const,
  audit: ["ataraxia", "audit"] as const,
  sources: ["ataraxia", "sources"] as const,
  builds: ["ataraxia", "builds"] as const,
  build: (id: string) => ["ataraxia", "builds", id] as const,
  analytics: ["ataraxia", "analytics"] as const,
};
