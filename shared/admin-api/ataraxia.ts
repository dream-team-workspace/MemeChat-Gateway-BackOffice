import { z } from "zod";

import { isoDateTimeSchema, paginatedSchema } from "./common.js";

const countSchema = z.number().int().nonnegative();
const positiveIntegerSchema = z.number().int().positive();
const previewPathSchema = z.string().nullish();
const dateSchema = isoDateTimeSchema.nullish();
export const ataraxiaResourceIdSchema = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,127}$/);
export const ataraxiaSlotSchema = z.enum(["avatar", "room", "furniture", "mascot"]);
export const ataraxiaFormatSchema = z.enum(["live2d", "glb", "image", "spritesheet"]);
export const ataraxiaAssetTierSchema = z.enum(["normal", "pro", "ultra", "untiered"]);
export const ataraxiaAssetAvailabilitySchema = z.enum([
  "draft", "listed", "library_only", "withdrawn",
]);
export const ataraxiaOfferCategorySchema = z.enum(["account_tier", "standalone_item", "bundle"]);
export const ataraxiaTierCodeSchema = z.enum(["", "basic", "pro", "ultra"]);
export const ataraxiaPurchaseTypeSchema = z.enum(["one_time", "subscription"]);
export const ataraxiaOfferAvailabilitySchema = z.enum(["draft", "listed", "delisted"]);

export const ataraxiaHealthSchema = z.object({
  publishedRevision: countSchema,
  publishedEtag: z.string().nullish(),
  publishedAt: dateSchema,
  storageMode: z.string(),
  assetsTotal: countSchema,
  assetsListed: countSchema,
  releasesTotal: countSchema,
  offersTotal: countSchema,
  tierOffersTotal: countSchema,
  standaloneOffersTotal: countSchema,
  customersTotal: countSchema,
  downloads200: countSchema,
  downloads206: countSchema,
  downloadErrors: countSchema,
  bytesServed: countSchema,
});

export const ataraxiaTranslationSchema = z.object({
  name: z.string(),
  description: z.string(),
});

const translationsSchema = z.record(z.string(), ataraxiaTranslationSchema);
const localizedFields = {
  defaultLocale: z.string().trim().min(1),
  translations: translationsSchema,
  previewThumbnailPath: previewPathSchema,
};

function hasDefaultTranslation(value: {
  defaultLocale: string;
  translations: z.infer<typeof translationsSchema>;
}) {
  return Boolean(
    Object.hasOwn(value.translations, value.defaultLocale) &&
      value.translations[value.defaultLocale]?.name.trim(),
  );
}

const defaultTranslationIssue = {
  path: ["translations"],
  message: "Add a name in the default locale.",
};

function hasValidOfferTier(offer: {
  offerCategory: z.infer<typeof ataraxiaOfferCategorySchema>;
  tierCode: z.infer<typeof ataraxiaTierCodeSchema>;
}) {
  return offer.offerCategory === "account_tier" ? Boolean(offer.tierCode) : !offer.tierCode;
}

const offerTierIssue = {
  path: ["tierCode"],
  message: "Only account tier offers have a tier code, and they require one.",
};

const assetFields = z.object({
  ...localizedFields,
  slot: ataraxiaSlotSchema,
  format: ataraxiaFormatSchema,
  tier: ataraxiaAssetTierSchema,
  availability: ataraxiaAssetAvailabilitySchema,
  previewVideoPath: previewPathSchema,
  previewModelPath: previewPathSchema,
  placementTypes: z.array(z.string()),
});

export const ataraxiaAssetSchema = assetFields.extend({
  assetId: ataraxiaResourceIdSchema,
  latestVersion: countSchema.nullish(),
  updatedAt: isoDateTimeSchema,
});
export const ataraxiaCreateAssetInputSchema = assetFields.extend({
  assetId: ataraxiaResourceIdSchema,
}).refine(hasDefaultTranslation, defaultTranslationIssue);
export const ataraxiaUpdateAssetInputSchema = assetFields.refine(
  hasDefaultTranslation, defaultTranslationIssue,
);

export const ataraxiaPreviewSchema = z.object({
  mediaId: ataraxiaResourceIdSchema,
  path: z.string(),
});

export const ataraxiaReleaseMetadataSchema = z.object({
  contentVersion: positiveIntegerSchema,
  packSchemaVersion: positiveIntegerSchema,
  minAppVersionCode: positiveIntegerSchema,
  qaNotes: z.string(),
  rightsSource: z.string(),
});

const releaseArchiveFields = {
  archivePath: z.string().min(1),
  archiveBytes: positiveIntegerSchema,
  expandedBytes: positiveIntegerSchema,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
};

export const ataraxiaCreateReleaseInputSchema = ataraxiaReleaseMetadataSchema.extend(
  releaseArchiveFields,
);
export const ataraxiaReleaseSchema = ataraxiaCreateReleaseInputSchema.extend({
  assetId: ataraxiaResourceIdSchema,
  status: z.string(),
  createdAt: isoDateTimeSchema,
});

const offerFields = z.object({
  ...localizedFields,
  offerCategory: ataraxiaOfferCategorySchema,
  tierCode: ataraxiaTierCodeSchema,
  platform: z.string().trim().min(1),
  purchaseType: ataraxiaPurchaseTypeSchema,
  storeProductId: z.string().trim().min(1),
  basePlanId: z.string().nullish(),
  billingPeriod: z.string().nullish(),
  displayPrice: z.string().nullish(),
  availability: ataraxiaOfferAvailabilitySchema,
  assetIds: z.array(ataraxiaResourceIdSchema),
});

export const ataraxiaOfferSchema = offerFields.extend({
  offerId: ataraxiaResourceIdSchema,
  tierCode: ataraxiaTierCodeSchema.default(""),
  updatedAt: isoDateTimeSchema,
}).refine(hasValidOfferTier, offerTierIssue);
export const ataraxiaCreateOfferInputSchema = offerFields.extend({
  offerId: ataraxiaResourceIdSchema,
}).refine(hasDefaultTranslation, defaultTranslationIssue).refine(hasValidOfferTier, offerTierIssue);
export const ataraxiaUpdateOfferInputSchema = offerFields
  .refine(hasDefaultTranslation, defaultTranslationIssue)
  .refine(hasValidOfferTier, offerTierIssue);

export const ataraxiaRevisionSchema = z.object({
  revision: positiveIntegerSchema,
  etag: z.string(),
  actor: z.string(),
  reason: z.string(),
  assetsCount: countSchema,
  offersCount: countSchema,
  rollbackOf: positiveIntegerSchema.nullish(),
  publishedAt: isoDateTimeSchema,
});

const reasonSchema = z.string().trim().min(1, "Enter a reason.");
export const ataraxiaPublishInputSchema = z.object({
  expectedRevision: countSchema,
  idempotencyKey: z.string().trim().min(1),
  reason: reasonSchema,
});
export const ataraxiaRollbackInputSchema = ataraxiaPublishInputSchema.extend({
  targetRevision: positiveIntegerSchema,
});

const customerFields = z.object({
  commerceAccountId: z.string().min(1),
  identitySubject: z.string(),
  revenueCatAppUserId: z.string(),
  accountTier: z.string(),
});
export const ataraxiaCustomerSummarySchema = customerFields.extend({
  grantsCount: countSchema,
  updatedAt: isoDateTimeSchema,
});
export const ataraxiaCustomerLibrarySchema = customerFields.extend({
  manifestRevision: countSchema,
  verifiedAt: dateSchema,
  assetAccess: z.array(z.object({
    assetId: ataraxiaResourceIdSchema,
    kind: ataraxiaPurchaseTypeSchema,
    accessUntil: dateSchema,
  })),
  subscriptions: z.array(z.object({
    offerId: ataraxiaResourceIdSchema,
    status: z.string(),
    renews: z.boolean().optional(),
    accessUntil: dateSchema,
  })),
});

export const ataraxiaCustomerGrantInputSchema = z.object({
  action: z.enum(["grant", "revoke"]),
  offerId: ataraxiaResourceIdSchema,
  kind: ataraxiaPurchaseTypeSchema,
  durationDays: positiveIntegerSchema.nullish(),
  reason: reasonSchema,
}).refine(
  ({ action, kind, durationDays }) =>
    action !== "grant" || kind !== "subscription" || durationDays != null,
  { path: ["durationDays"], message: "Enter a duration for the subscription grant." },
);

export const ataraxiaAuditEntrySchema = z.object({
  id: z.union([z.string(), countSchema]),
  actor: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  reason: z.string(),
  createdAt: isoDateTimeSchema,
});

const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/);
export const ataraxiaXmlStatusSchema = z.enum(["present", "missing", "invalid"]);

export const ataraxiaArchiveFormatSchema = z.literal("ataraxia-zip-v1");
export const ataraxiaArchiveChunkBytes = 1_048_576;
export const ataraxiaArchiveFrameOverheadBytes = 28;
export const ataraxiaMaxZipBytes = 134_217_728;

/** Encrypted length for `ceil(zipBytes / 1 MiB)` AES-GCM frames (12-byte nonce + 16-byte tag each). */
export function ataraxiaEncryptedArchiveBytes(zipBytes: number) {
  return (
    zipBytes +
    ataraxiaArchiveFrameOverheadBytes *
      Math.ceil(zipBytes / ataraxiaArchiveChunkBytes)
  );
}

function parseArchiveUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export const ataraxiaDeliveryManifestSchema = z
  .object({
    format: ataraxiaArchiveFormatSchema,
    assetId: ataraxiaResourceIdSchema,
    contentVersion: positiveIntegerSchema,
    zipSha256: sha256Schema,
    zipBytes: z.number().int().min(1).max(ataraxiaMaxZipBytes),
    sha256: sha256Schema,
    bytes: z.number().int().positive(),
    url: z.string().min(1).max(2048),
  })
  .superRefine((value, ctx) => {
    if (value.bytes !== ataraxiaEncryptedArchiveBytes(value.zipBytes)) {
      ctx.addIssue({
        code: "custom",
        path: ["bytes"],
        message: "Encrypted archive length does not match the chunk framing.",
      });
    }
    const parsed = parseArchiveUrl(value.url);
    if (
      !parsed ||
      parsed.protocol !== "https:" ||
      parsed.username !== "" ||
      parsed.password !== "" ||
      parsed.search !== "" ||
      parsed.hash !== "" ||
      parsed.pathname !== "/" + value.sha256 + ".zip.enc"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["url"],
        message: "Archive URL must be https://<host>/<sha256>.zip.enc without credentials.",
      });
    }
  });

/**
 * Per-archive unlock response. The key is standard padded base64 of 32 bytes;
 * the canonical last-character set rejects non-canonical padding bits.
 */
export const ataraxiaDeliveryUnlockSchema = z.object({
  sha256: sha256Schema,
  key: z
    .string()
    .regex(/^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/, "Unlock key must be canonical padded base64."),
});

export const ataraxiaReleaseVerificationSchema = z.object({
  assetId: ataraxiaResourceIdSchema,
  contentVersion: positiveIntegerSchema,
  format: ataraxiaArchiveFormatSchema,
  sha256: sha256Schema,
  encryptedSha256: sha256Schema,
  zipBytes: positiveIntegerSchema,
  encryptedBytes: positiveIntegerSchema,
  entryCount: positiveIntegerSchema,
  expandedBytes: positiveIntegerSchema,
  cacheHit: z.boolean(),
  verifyCount: positiveIntegerSchema,
  verifiedAt: isoDateTimeSchema,
});
export const ataraxiaEncryptionStatusSchema = z.enum(["encrypted", "plaintext", "unknown"]);

export const ataraxiaSourceSchema = z.object({
  sourceId: ataraxiaResourceIdSchema,
  format: ataraxiaFormatSchema,
  bytes: countSchema,
  sha256: sha256Schema,
  rightsSource: z.string(),
  rightsCleared: z.boolean(),
  xmlStatus: ataraxiaXmlStatusSchema,
  unresolvedMappings: z.array(z.string().max(128)).max(100),
  encryptionStatus: ataraxiaEncryptionStatusSchema,
  updatedAt: isoDateTimeSchema,
});

export const ataraxiaCreateBuildInputSchema = z.object({
  sourceId: ataraxiaResourceIdSchema,
  contentVersion: positiveIntegerSchema,
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});

export const ataraxiaBuildIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/);
export const ataraxiaBuildStatusSchema = z.enum(["pending", "validated", "failed"]);

export const ataraxiaBuildAcceptedSchema = z.object({
  buildId: ataraxiaBuildIdSchema,
});

export const ataraxiaBuildSchema = z.object({
  buildId: ataraxiaBuildIdSchema,
  assetId: ataraxiaResourceIdSchema,
  sourceId: ataraxiaResourceIdSchema,
  contentVersion: positiveIntegerSchema,
  status: ataraxiaBuildStatusSchema,
  sha256: sha256Schema.nullish(),
  archiveBytes: positiveIntegerSchema.nullish(),
  expandedBytes: positiveIntegerSchema.nullish(),
  xmlStatus: ataraxiaXmlStatusSchema.nullish(),
  unresolvedMappings: z.array(z.string().max(128)).max(100),
  rightsCleared: z.boolean().nullish(),
  encryptionStatus: ataraxiaEncryptionStatusSchema.nullish(),
  failureCode: z.string().nullish(),
  failureMessage: z.string().max(500).nullish(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const ataraxiaSessionRefSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:*~-]{0,127}$/);
export const ataraxiaSessionStateSchema = z.enum(["active", "expired", "revoked"]);
export const ataraxiaSessionSchema = z.object({
  ref: ataraxiaSessionRefSchema,
  createdAt: isoDateTimeSchema,
  expiresAt: isoDateTimeSchema,
  revokedAt: dateSchema,
  state: ataraxiaSessionStateSchema,
});
export const ataraxiaSessionRevokeInputSchema = z.object({
  reason: reasonSchema,
});

const analyticsDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date.")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return (
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month - 1 &&
      parsed.getUTCDate() === day
    );
  }, "Enter a valid calendar date.");

function analyticsFilterSchema(label: string) {
  return z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, `Use a bounded ${label} value.`);
}

export const ataraxiaAnalyticsQuerySchema = z
  .object({
    from: analyticsDateSchema,
    to: analyticsDateSchema,
    interval: z.literal("day").default("day"),
    release: analyticsFilterSchema("release").optional(),
    renderer: analyticsFilterSchema("renderer").optional(),
    outcome: analyticsFilterSchema("outcome").optional(),
  })
  .superRefine((value, ctx) => {
    const from = Date.parse(value.from + "T00:00:00Z");
    const to = Date.parse(value.to + "T00:00:00Z");
    if (to < from) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "The end date must not precede the start date." });
      return;
    }
    if ((to - from) / 86_400_000 > 30) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "Analytics queries are capped at 31 days." });
    }
  });

const rateSchema = z.number().min(0).max(1);
const analyticsMetricsShape = {
  requestsTotal: countSchema,
  requestsFailed: countSchema,
  requestErrorRate: rateSchema,
  latencyP50Ms: z.number().nonnegative().nullish(),
  latencyP95Ms: z.number().nonnegative().nullish(),
  bytesDelivered: countSchema,
  bytesReadUpstream: countSchema,
  downloads200: countSchema,
  downloads206: countSchema,
  downloads416: countSchema,
  installAttempts: countSchema,
  installSuccesses: countSchema,
  mountAttempts: countSchema,
  mountSuccesses: countSchema,
  installSuccessRate: rateSchema.nullish(),
  mountSuccessRate: rateSchema.nullish(),
};

export const ataraxiaAnalyticsTotalsSchema = z.object(analyticsMetricsShape);
export const ataraxiaAnalyticsBucketSchema = z.object({
  bucketStart: isoDateTimeSchema,
  release: z.string().nullish(),
  renderer: z.string().nullish(),
  outcome: z.string().nullish(),
  ...analyticsMetricsShape,
});
export const ataraxiaAnalyticsMetaSchema = z.object({
  consentCoverage: rateSchema.nullish(),
  ingestionLagSeconds: countSchema.nullish(),
  missingSamples: z.boolean(),
  delayed: z.boolean(),
});
export const ataraxiaAnalyticsSchema = z.object({
  from: z.string(),
  to: z.string(),
  interval: z.literal("day"),
  buckets: z.array(ataraxiaAnalyticsBucketSchema),
  totals: ataraxiaAnalyticsTotalsSchema,
  meta: ataraxiaAnalyticsMetaSchema,
});

export const ataraxiaAssetPageSchema = paginatedSchema(ataraxiaAssetSchema);
export const ataraxiaReleasePageSchema = paginatedSchema(ataraxiaReleaseSchema);
export const ataraxiaOfferPageSchema = paginatedSchema(ataraxiaOfferSchema);
export const ataraxiaRevisionPageSchema = paginatedSchema(ataraxiaRevisionSchema);
export const ataraxiaCustomerPageSchema = paginatedSchema(ataraxiaCustomerSummarySchema);
export const ataraxiaAuditPageSchema = paginatedSchema(ataraxiaAuditEntrySchema);
export const ataraxiaSourcePageSchema = paginatedSchema(ataraxiaSourceSchema);
export const ataraxiaSessionPageSchema = paginatedSchema(ataraxiaSessionSchema);

export type AtaraxiaHealth = z.infer<typeof ataraxiaHealthSchema>;
export type AtaraxiaTranslation = z.infer<typeof ataraxiaTranslationSchema>;
export type AtaraxiaSlot = z.infer<typeof ataraxiaSlotSchema>;
export type AtaraxiaAssetAvailability = z.infer<typeof ataraxiaAssetAvailabilitySchema>;
export type AtaraxiaAsset = z.infer<typeof ataraxiaAssetSchema>;
export type AtaraxiaCreateAssetInput = z.infer<typeof ataraxiaCreateAssetInputSchema>;
export type AtaraxiaUpdateAssetInput = z.infer<typeof ataraxiaUpdateAssetInputSchema>;
export type AtaraxiaPreview = z.infer<typeof ataraxiaPreviewSchema>;
export type AtaraxiaReleaseMetadata = z.infer<typeof ataraxiaReleaseMetadataSchema>;
export type AtaraxiaCreateReleaseInput = z.infer<typeof ataraxiaCreateReleaseInputSchema>;
export type AtaraxiaRelease = z.infer<typeof ataraxiaReleaseSchema>;
export type AtaraxiaOfferCategory = z.infer<typeof ataraxiaOfferCategorySchema>;
export type AtaraxiaOffer = z.infer<typeof ataraxiaOfferSchema>;
export type AtaraxiaCreateOfferInput = z.infer<typeof ataraxiaCreateOfferInputSchema>;
export type AtaraxiaUpdateOfferInput = z.infer<typeof ataraxiaUpdateOfferInputSchema>;
export type AtaraxiaRevision = z.infer<typeof ataraxiaRevisionSchema>;
export type AtaraxiaPublishInput = z.infer<typeof ataraxiaPublishInputSchema>;
export type AtaraxiaRollbackInput = z.infer<typeof ataraxiaRollbackInputSchema>;
export type AtaraxiaCustomerSummary = z.infer<typeof ataraxiaCustomerSummarySchema>;
export type AtaraxiaCustomerLibrary = z.infer<typeof ataraxiaCustomerLibrarySchema>;
export type AtaraxiaCustomerGrantInput = z.infer<typeof ataraxiaCustomerGrantInputSchema>;
export type AtaraxiaAuditEntry = z.infer<typeof ataraxiaAuditEntrySchema>;
export type AtaraxiaSource = z.infer<typeof ataraxiaSourceSchema>;
export type AtaraxiaCreateBuildInput = z.infer<typeof ataraxiaCreateBuildInputSchema>;
export type AtaraxiaBuildAccepted = z.infer<typeof ataraxiaBuildAcceptedSchema>;
export type AtaraxiaBuildStatus = z.infer<typeof ataraxiaBuildStatusSchema>;
export type AtaraxiaBuild = z.infer<typeof ataraxiaBuildSchema>;
export type AtaraxiaDeliveryManifest = z.infer<typeof ataraxiaDeliveryManifestSchema>;
export type AtaraxiaDeliveryUnlock = z.infer<typeof ataraxiaDeliveryUnlockSchema>;
export type AtaraxiaReleaseVerification = z.infer<typeof ataraxiaReleaseVerificationSchema>;
export type AtaraxiaXmlStatus = z.infer<typeof ataraxiaXmlStatusSchema>;
export type AtaraxiaEncryptionStatus = z.infer<typeof ataraxiaEncryptionStatusSchema>;
export type AtaraxiaSession = z.infer<typeof ataraxiaSessionSchema>;
export type AtaraxiaSessionState = z.infer<typeof ataraxiaSessionStateSchema>;
export type AtaraxiaSessionRevokeInput = z.infer<typeof ataraxiaSessionRevokeInputSchema>;
export type AtaraxiaAnalyticsQuery = z.infer<typeof ataraxiaAnalyticsQuerySchema>;
export type AtaraxiaAnalytics = z.infer<typeof ataraxiaAnalyticsSchema>;
export type AtaraxiaAnalyticsBucket = z.infer<typeof ataraxiaAnalyticsBucketSchema>;
export type AtaraxiaAnalyticsTotals = z.infer<typeof ataraxiaAnalyticsTotalsSchema>;
export type AtaraxiaAnalyticsMeta = z.infer<typeof ataraxiaAnalyticsMetaSchema>;
