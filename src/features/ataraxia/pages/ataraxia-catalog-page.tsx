import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";

import { ataraxiaAssetAvailabilitySchema, ataraxiaSlotSchema, type AtaraxiaAsset } from "@shared/admin-api";

import { EmptyState } from "@/components/common/async-state";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { FormField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { AtaraxiaAssetDialog } from "../components/ataraxia-asset-dialog";
import { AtaraxiaPagination, AtaraxiaQueryState } from "../components/ataraxia-query-state";
import { useAtaraxiaCursor } from "../hooks/use-ataraxia-cursor";
import { ataraxiaErrorMessage, readableValue } from "../lib/ataraxia-format";
import { useWithdrawAtaraxiaAsset } from "../mutations/ataraxia.mutations";
import { ataraxiaAssetsQueryOptions } from "../queries/ataraxia.queries";

export function AtaraxiaCatalogPage() {
  const pagination = useAtaraxiaCursor();
  const [slot, setSlot] = useState("");
  const [availability, setAvailability] = useState("");
  const [editing, setEditing] = useState<AtaraxiaAsset | "new" | null>(null);
  const [withdrawing, setWithdrawing] = useState<AtaraxiaAsset | null>(null);
  const assets = useQuery(ataraxiaAssetsQueryOptions({
    cursor: pagination.cursor,
    slot: ataraxiaSlotSchema.safeParse(slot).data,
    availability: ataraxiaAssetAvailabilitySchema.safeParse(availability).data,
  }));
  const withdraw = useWithdrawAtaraxiaAsset();
  const rows = (assets.data?.items ?? []).filter(
    (asset) => (!slot || asset.slot === slot) && (!availability || asset.availability === availability),
  );

  return (
    <div className="animate-in space-y-6">
      <PageHeader
        eyebrow="Ataraxia"
        title="Catalog"
        description="Manage visual assets, localized listings, and storefront availability."
        actions={
          <Button type="button" disabled={!assets.isSuccess} onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add asset
          </Button>
        }
      />
      <div className="grid max-w-sm grid-cols-2 gap-3">
        <FormField label="Slot" htmlFor="ataraxia-catalog-slot">
          <Select id="ataraxia-catalog-slot" value={slot} onChange={(event) => {
            setSlot(event.target.value);
            pagination.reset();
          }}>
            <option value="">All slots</option>
            {ataraxiaSlotSchema.options.map((option) => <option key={option}>{option}</option>)}
          </Select>
        </FormField>
        <FormField label="Availability" htmlFor="ataraxia-catalog-availability">
          <Select id="ataraxia-catalog-availability" value={availability} onChange={(event) => {
            setAvailability(event.target.value);
            pagination.reset();
          }}>
            <option value="">All availability</option>
            {ataraxiaAssetAvailabilitySchema.options.map((option) => (
              <option key={option} value={option}>{readableValue(option)}</option>
            ))}
          </Select>
        </FormField>
      </div>
      <AtaraxiaQueryState query={assets}>
        <Card>
          {rows.length ? (
            <Table aria-label="Catalog assets">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className="pl-5">Asset</TableHead>
                  <TableHead scope="col">Slot</TableHead>
                  <TableHead scope="col">Format</TableHead>
                  <TableHead scope="col">Tier</TableHead>
                  <TableHead scope="col">Availability</TableHead>
                  <TableHead scope="col">Latest version</TableHead>
                  <TableHead scope="col" className="pr-5 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((asset) => (
                  <TableRow key={asset.assetId}>
                    <TableCell className="min-w-40 pl-5">
                      <div className="font-medium">{asset.translations[asset.defaultLocale]?.name || asset.assetId}</div>
                      <div className="font-mono text-xs text-muted-foreground">{asset.assetId}</div>
                    </TableCell>
                    <TableCell className="capitalize">{asset.slot}</TableCell>
                    <TableCell>{asset.format}</TableCell>
                    <TableCell className="capitalize">{asset.tier}</TableCell>
                    <TableCell><Badge variant="outline" className="capitalize">{readableValue(asset.availability)}</Badge></TableCell>
                    <TableCell className="tabular-nums">{asset.latestVersion || "—"}</TableCell>
                    <TableCell className="pr-5">
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => setEditing(asset)} aria-label={"Edit " + asset.assetId}>
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={asset.availability === "withdrawn"}
                          onClick={() => { withdraw.reset(); setWithdrawing(asset); }}
                          aria-label={"Withdraw " + asset.assetId}
                        >
                          Withdraw
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState title={slot || availability ? "No assets match these filters" : "No catalog assets"} />
          )}
          <AtaraxiaPagination cursor={pagination.cursor} nextCursor={assets.data?.nextCursor ?? null} onPrevious={pagination.previous} onNext={pagination.next} />
        </Card>
      </AtaraxiaQueryState>

      {editing ? <AtaraxiaAssetDialog asset={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} /> : null}
      {withdrawing ? (
        <ConfirmDialog
          open
          title="Withdraw asset"
          description={`Change ${withdrawing.assetId} to Withdrawn in the catalog. Review the impact on linked offers before publishing.`}
          confirmLabel="Withdraw asset"
          pending={withdraw.isPending}
          error={withdraw.error ? ataraxiaErrorMessage(withdraw.error) : undefined}
          onOpenChange={(open) => { if (!open) setWithdrawing(null); }}
          onConfirm={() => withdraw.mutate(withdrawing.assetId, { onSuccess: () => setWithdrawing(null) })}
        />
      ) : null}
    </div>
  );
}
