import { useState } from "react";

import {
  ataraxiaCreateOfferInputSchema,
  ataraxiaOfferAvailabilitySchema,
  ataraxiaPurchaseTypeSchema,
  ataraxiaTierCodeSchema,
  ataraxiaUpdateOfferInputSchema,
  type AtaraxiaOffer,
  type AtaraxiaOfferCategory,
} from "@shared/admin-api";

import { FormField } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

import { ataraxiaErrorMessage, fieldText, readableValue, splitValues, validationMessage } from "../lib/ataraxia-format";
import { useCreateAtaraxiaOffer, useUpdateAtaraxiaOffer } from "../mutations/ataraxia.mutations";
import { AtaraxiaFormDialog } from "./ataraxia-form-dialog";
import { emptyLocalizedContent } from "../lib/ataraxia-localized-content";
import { AtaraxiaTranslations } from "./ataraxia-translations";

export function AtaraxiaOfferDialog({
  offer,
  category,
  categoryLabel,
  onClose,
}: {
  offer?: AtaraxiaOffer;
  category: AtaraxiaOfferCategory;
  categoryLabel: string;
  onClose: () => void;
}) {
  const [localized, setLocalized] = useState(offer ?? emptyLocalizedContent);
  const [purchaseType, setPurchaseType] = useState(
    offer?.purchaseType ?? (category === "account_tier" ? "subscription" : "one_time"),
  );
  const [error, setError] = useState<string | null>(null);
  const create = useCreateAtaraxiaOffer();
  const update = useUpdateAtaraxiaOffer(offer?.offerId ?? "");
  const mutation = offer ? update : create;

  function handleSubmit(fields: FormData) {
    setError(null);
    const input = {
      defaultLocale: localized.defaultLocale,
      translations: localized.translations,
      offerCategory: category,
      tierCode: fieldText(fields, "tierCode"),
      platform: fieldText(fields, "platform"),
      purchaseType,
      storeProductId: fieldText(fields, "storeProductId"),
      basePlanId: fieldText(fields, "basePlanId"),
      billingPeriod: fieldText(fields, "billingPeriod"),
      displayPrice: fieldText(fields, "displayPrice"),
      availability: fieldText(fields, "availability"),
      previewThumbnailPath: fieldText(fields, "thumbnail"),
      assetIds: splitValues(fieldText(fields, "assetIds")),
    };
    const handlers = { onSuccess: onClose, onError: (error: Error) => setError(ataraxiaErrorMessage(error)) };
    if (offer) {
      const parsed = ataraxiaUpdateOfferInputSchema.safeParse(input);
      if (parsed.success) update.mutate(parsed.data, handlers);
      else setError(validationMessage(parsed.error));
    } else {
      const parsed = ataraxiaCreateOfferInputSchema.safeParse({ ...input, offerId: fieldText(fields, "offerId") });
      if (parsed.success) create.mutate(parsed.data, handlers);
      else setError(validationMessage(parsed.error));
    }
  }

  return (
    <AtaraxiaFormDialog
      title={offer ? "Edit offer" : "Add offer"}
      description={categoryLabel}
      submitLabel={offer ? "Save offer" : "Add offer"}
      pending={mutation.isPending}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <FormField htmlFor="ataraxia-offer-id" label="Offer ID">
        <Input id="ataraxia-offer-id" name="offerId" defaultValue={offer?.offerId} disabled={Boolean(offer)} required className="font-mono" />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField htmlFor="ataraxia-offer-platform" label="Store platform">
          <Input id="ataraxia-offer-platform" name="platform" defaultValue={offer?.platform ?? "google_play"} required />
        </FormField>
        <FormField htmlFor="ataraxia-offer-purchase-type" label="Purchase type">
          <Select
            id="ataraxia-offer-purchase-type"
            value={purchaseType}
            onChange={(event) => setPurchaseType(ataraxiaPurchaseTypeSchema.parse(event.target.value))}
          >
            {ataraxiaPurchaseTypeSchema.options.map((option) => (
              <option key={option} value={option}>{readableValue(option)}</option>
            ))}
          </Select>
        </FormField>
        {category === "account_tier" ? (
          <FormField htmlFor="ataraxia-offer-tier" label="Account tier">
            <Select id="ataraxia-offer-tier" name="tierCode" defaultValue={offer?.tierCode || "basic"} required>
              {ataraxiaTierCodeSchema.options.filter(Boolean).map((option) => <option key={option}>{option}</option>)}
            </Select>
          </FormField>
        ) : null}
        <FormField htmlFor="ataraxia-offer-availability" label="Availability">
          <Select id="ataraxia-offer-availability" name="availability" defaultValue={offer?.availability ?? "draft"}>
            {ataraxiaOfferAvailabilitySchema.options.filter(
              (option) => option !== "delisted" || offer?.availability === option,
            ).map((option) => <option key={option}>{option}</option>)}
          </Select>
        </FormField>
      </div>
      <FormField htmlFor="ataraxia-offer-product" label="Store product ID">
        <Input id="ataraxia-offer-product" name="storeProductId" defaultValue={offer?.storeProductId} required className="font-mono" />
      </FormField>
      {purchaseType === "subscription" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField htmlFor="ataraxia-offer-base-plan" label="Base plan ID">
            <Input id="ataraxia-offer-base-plan" name="basePlanId" defaultValue={offer?.basePlanId ?? ""} required />
          </FormField>
          <FormField htmlFor="ataraxia-offer-period" label="Billing period">
            <Input id="ataraxia-offer-period" name="billingPeriod" defaultValue={offer?.billingPeriod ?? ""} placeholder="P1M" required />
          </FormField>
        </div>
      ) : null}
      <FormField htmlFor="ataraxia-offer-price" label="Display price">
        <Input id="ataraxia-offer-price" name="displayPrice" defaultValue={offer?.displayPrice ?? ""} />
      </FormField>
      <AtaraxiaTranslations value={localized} onChange={setLocalized} />
      <FormField htmlFor="ataraxia-offer-thumbnail" label="Thumbnail path">
        <Input id="ataraxia-offer-thumbnail" name="thumbnail" defaultValue={offer?.previewThumbnailPath ?? ""} />
      </FormField>
      <FormField htmlFor="ataraxia-offer-assets" label="Included asset IDs" hint="Separate IDs with commas.">
        <Input id="ataraxia-offer-assets" name="assetIds" defaultValue={offer?.assetIds.join(", ")} className="font-mono" />
      </FormField>
    </AtaraxiaFormDialog>
  );
}
