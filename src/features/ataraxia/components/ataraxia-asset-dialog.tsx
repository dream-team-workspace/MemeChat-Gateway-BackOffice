import { useState } from "react";

import {
  ataraxiaAssetAvailabilitySchema,
  ataraxiaAssetTierSchema,
  ataraxiaCreateAssetInputSchema,
  ataraxiaFormatSchema,
  ataraxiaSlotSchema,
  ataraxiaUpdateAssetInputSchema,
  type AtaraxiaAsset,
} from "@shared/admin-api";

import { FormField } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

import { ataraxiaErrorMessage, fieldText, readableValue, splitValues, validationMessage } from "../lib/ataraxia-format";
import { useCreateAtaraxiaAsset, useUpdateAtaraxiaAsset } from "../mutations/ataraxia.mutations";
import { AtaraxiaFormDialog } from "./ataraxia-form-dialog";
import { emptyLocalizedContent } from "../lib/ataraxia-localized-content";
import { AtaraxiaTranslations } from "./ataraxia-translations";

export function AtaraxiaAssetDialog({
  asset,
  onClose,
}: {
  asset?: AtaraxiaAsset;
  onClose: () => void;
}) {
  const [localized, setLocalized] = useState(asset ?? emptyLocalizedContent);
  const [error, setError] = useState<string | null>(null);
  const create = useCreateAtaraxiaAsset();
  const update = useUpdateAtaraxiaAsset(asset?.assetId ?? "");
  const mutation = asset ? update : create;

  function handleSubmit(fields: FormData) {
    setError(null);
    const input = {
      defaultLocale: localized.defaultLocale,
      translations: localized.translations,
      slot: fieldText(fields, "slot"),
      format: fieldText(fields, "format"),
      tier: fieldText(fields, "tier"),
      availability: fieldText(fields, "availability"),
      previewThumbnailPath: fieldText(fields, "thumbnail") || "",
      previewVideoPath: fieldText(fields, "video") || "",
      previewModelPath: fieldText(fields, "modelPreview") || null,
      placementTypes: splitValues(fieldText(fields, "placements")),
    };
    const handlers = { onSuccess: onClose, onError: (error: Error) => setError(ataraxiaErrorMessage(error)) };
    if (asset) {
      const parsed = ataraxiaUpdateAssetInputSchema.safeParse(input);
      if (parsed.success) update.mutate(parsed.data, handlers);
      else setError(validationMessage(parsed.error));
    } else {
      const parsed = ataraxiaCreateAssetInputSchema.safeParse({ ...input, assetId: fieldText(fields, "assetId") });
      if (parsed.success) create.mutate(parsed.data, handlers);
      else setError(validationMessage(parsed.error));
    }
  }

  return (
    <AtaraxiaFormDialog
      title={asset ? "Edit catalog asset" : "Add catalog asset"}
      submitLabel={asset ? "Save asset" : "Add asset"}
      pending={mutation.isPending}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <FormField htmlFor="ataraxia-asset-id" label="Asset ID">
        <Input id="ataraxia-asset-id" name="assetId" defaultValue={asset?.assetId} disabled={Boolean(asset)} required className="font-mono" />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField htmlFor="ataraxia-asset-slot" label="Slot">
          <Select id="ataraxia-asset-slot" name="slot" defaultValue={asset?.slot ?? "furniture"}>
            {ataraxiaSlotSchema.options.map((option) => <option key={option}>{option}</option>)}
          </Select>
        </FormField>
        <FormField htmlFor="ataraxia-asset-format" label="Format">
          <Select id="ataraxia-asset-format" name="format" defaultValue={asset?.format ?? "glb"}>
            {ataraxiaFormatSchema.options.map((option) => <option key={option}>{option}</option>)}
          </Select>
        </FormField>
        <FormField htmlFor="ataraxia-asset-tier" label="Asset tier">
          <Select id="ataraxia-asset-tier" name="tier" defaultValue={asset?.tier ?? "untiered"}>
            {ataraxiaAssetTierSchema.options.map((option) => <option key={option}>{option}</option>)}
          </Select>
        </FormField>
        <FormField htmlFor="ataraxia-asset-availability" label="Availability">
          <Select id="ataraxia-asset-availability" name="availability" defaultValue={asset?.availability ?? "draft"}>
            {ataraxiaAssetAvailabilitySchema.options.filter(
              (option) => option !== "withdrawn" || asset?.availability === option,
            ).map((option) => <option key={option} value={option}>{readableValue(option)}</option>)}
          </Select>
        </FormField>
      </div>
      <AtaraxiaTranslations value={localized} onChange={setLocalized} />
      <FormField htmlFor="ataraxia-asset-thumbnail" label="Thumbnail path">
        <Input id="ataraxia-asset-thumbnail" name="thumbnail" defaultValue={asset?.previewThumbnailPath ?? ""} />
      </FormField>
      <FormField htmlFor="ataraxia-asset-video" label="Video preview path">
        <Input id="ataraxia-asset-video" name="video" defaultValue={asset?.previewVideoPath ?? ""} />
      </FormField>
      <FormField htmlFor="ataraxia-asset-model-preview" label="Optimized GLB preview path" hint="Public storefront preview only; never the paid model.">
        <Input id="ataraxia-asset-model-preview" name="modelPreview" defaultValue={asset?.previewModelPath ?? ""} />
      </FormField>
      <FormField htmlFor="ataraxia-asset-placements" label="Placement types" hint="Separate values with commas.">
        <Input
          id="ataraxia-asset-placements"
          name="placements"
          defaultValue={asset?.placementTypes.join(", ")}
        />
      </FormField>
    </AtaraxiaFormDialog>
  );
}
