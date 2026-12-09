import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";

import { ataraxiaOfferCategorySchema, type AtaraxiaOffer, type AtaraxiaOfferCategory } from "@shared/admin-api";

import { EmptyState } from "@/components/common/async-state";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";

import { AtaraxiaOfferDialog } from "../components/ataraxia-offer-dialog";
import { AtaraxiaPagination, AtaraxiaQueryState } from "../components/ataraxia-query-state";
import { useAtaraxiaCursor } from "../hooks/use-ataraxia-cursor";
import { ataraxiaErrorMessage, readableValue } from "../lib/ataraxia-format";
import { useDelistAtaraxiaOffer } from "../mutations/ataraxia.mutations";
import { ataraxiaOffersQueryOptions } from "../queries/ataraxia.queries";

const categories: Record<AtaraxiaOfferCategory, string> = {
  account_tier: "Account Tier Plans",
  standalone_item: "Standalone Furniture & Peripherals",
  bundle: "Bundles",
};

export function AtaraxiaOffersPage() {
  const [category, setCategory] = useState<AtaraxiaOfferCategory>("account_tier");
  const [editing, setEditing] = useState<AtaraxiaOffer | "new" | null>(null);
  const [delisting, setDelisting] = useState<AtaraxiaOffer | null>(null);
  const pagination = useAtaraxiaCursor();
  const offers = useQuery(ataraxiaOffersQueryOptions({ offerCategory: category, cursor: pagination.cursor }));
  const delist = useDelistAtaraxiaOffer();
  const rows = (offers.data?.items ?? []).filter((offer) => offer.offerCategory === category);

  return (
    <div className="animate-in space-y-6">
      <PageHeader
        eyebrow="Ataraxia"
        title="Offers & pricing"
        description="Manage Google Play products, display prices, and the assets each offer unlocks."
        actions={
          <Button type="button" disabled={!offers.isSuccess} onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add offer
          </Button>
        }
      />
      <Tabs.Root
        value={category}
        onValueChange={(value) => {
          setCategory(ataraxiaOfferCategorySchema.parse(value));
          pagination.reset();
        }}
      >
        <Tabs.List label="Offer categories" className="flex-wrap border-b border-border">
          {ataraxiaOfferCategorySchema.options.map((option) => (
            <Tabs.Trigger key={option} value={option}>{categories[option]}</Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Panel value={category} className="mt-4">
          <AtaraxiaQueryState query={offers}>
            <Card>
              {rows.length ? (
                <Table aria-label={categories[category]}>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col" className="pl-5">Offer</TableHead>
                      {category === "account_tier" ? <TableHead scope="col">Account tier</TableHead> : null}
                      <TableHead scope="col">Store product</TableHead>
                      <TableHead scope="col">Purchase</TableHead>
                      <TableHead scope="col">Display price</TableHead>
                      <TableHead scope="col">Availability</TableHead>
                      <TableHead scope="col" className="pr-5 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((offer) => (
                      <TableRow key={offer.offerId}>
                        <TableCell className="min-w-40 pl-5">
                          <div className="font-medium">{offer.translations[offer.defaultLocale]?.name || offer.offerId}</div>
                          <div className="font-mono text-xs text-muted-foreground">{offer.offerId}</div>
                        </TableCell>
                        {category === "account_tier" ? <TableCell className="capitalize">{offer.tierCode || "—"}</TableCell> : null}
                        <TableCell className="font-mono text-xs">{offer.storeProductId}</TableCell>
                        <TableCell className="capitalize">{readableValue(offer.purchaseType)}</TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">{offer.displayPrice || "—"}</TableCell>
                        <TableCell><Badge variant="outline" className="capitalize">{offer.availability}</Badge></TableCell>
                        <TableCell className="pr-5">
                          <div className="flex justify-end gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(offer)} aria-label={"Edit " + offer.offerId}>
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={offer.availability === "delisted"}
                              onClick={() => { delist.reset(); setDelisting(offer); }}
                              aria-label={"Delist " + offer.offerId}
                            >
                              Delist
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <EmptyState title="No offers in this category" />
              )}
              <AtaraxiaPagination cursor={pagination.cursor} nextCursor={offers.data?.nextCursor ?? null} onPrevious={pagination.previous} onNext={pagination.next} />
            </Card>
          </AtaraxiaQueryState>
        </Tabs.Panel>
      </Tabs.Root>

      {editing ? (
        <AtaraxiaOfferDialog
          offer={editing === "new" ? undefined : editing}
          category={category}
          categoryLabel={categories[category]}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {delisting ? (
        <ConfirmDialog
          open
          title="Delist offer"
          description={`Remove ${delisting.offerId} from the storefront at the next publish. Existing customer grants remain in their libraries.`}
          confirmLabel="Delist offer"
          pending={delist.isPending}
          error={delist.error ? ataraxiaErrorMessage(delist.error) : undefined}
          onOpenChange={(open) => { if (!open) setDelisting(null); }}
          onConfirm={() => delist.mutate(delisting.offerId, { onSuccess: () => setDelisting(null) })}
        />
      ) : null}
    </div>
  );
}
