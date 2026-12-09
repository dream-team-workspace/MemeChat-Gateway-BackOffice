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

export const ataraxiaAssetPageSchema = paginatedSchema(ataraxiaAssetSchema);
export const ataraxiaReleasePageSchema = paginatedSchema(ataraxiaReleaseSchema);
export const ataraxiaOfferPageSchema = paginatedSchema(ataraxiaOfferSchema);
export const ataraxiaRevisionPageSchema = paginatedSchema(ataraxiaRevisionSchema);
export const ataraxiaCustomerPageSchema = paginatedSchema(ataraxiaCustomerSummarySchema);
export const ataraxiaAuditPageSchema = paginatedSchema(ataraxiaAuditEntrySchema);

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
