import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  ataraxiaSessionRevokeInputSchema,
  type AtaraxiaCustomerLibrary,
  type AtaraxiaSession,
} from "@shared/admin-api";

import { EmptyState } from "@/components/common/async-state";
import { FormField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

import { AtaraxiaFormDialog } from "../components/ataraxia-form-dialog";
import { AtaraxiaGrantDialog } from "../components/ataraxia-grant-dialog";
import { AtaraxiaActionError, AtaraxiaPagination, AtaraxiaQueryState } from "../components/ataraxia-query-state";
import { useAtaraxiaCursor } from "../hooks/use-ataraxia-cursor";
import { ataraxiaErrorMessage, fieldText, readableValue, validationMessage } from "../lib/ataraxia-format";
import { useRefreshAtaraxiaLibrary, useRevokeAtaraxiaSession } from "../mutations/ataraxia.mutations";
import {
  ataraxiaCustomersQueryOptions,
  ataraxiaLibraryQueryOptions,
  ataraxiaSessionsQueryOptions,
} from "../queries/ataraxia.queries";

function LibraryAccess({ assetAccess, subscriptions }: Pick<AtaraxiaCustomerLibrary, "assetAccess" | "subscriptions">) {
  return (
    <>
      <Card>
        <CardHeader><CardTitle>Asset access</CardTitle></CardHeader>
        {assetAccess.length ? (
          <Table aria-label="Asset access">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="pl-5">Asset ID</TableHead>
                <TableHead scope="col">Kind</TableHead>
                <TableHead scope="col">Access until</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assetAccess.map((asset) => (
                <TableRow key={asset.assetId}>
                  <TableCell className="pl-5 font-mono text-xs">{asset.assetId}</TableCell>
                  <TableCell className="capitalize">{readableValue(asset.kind)}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {asset.accessUntil ? formatDateTime(asset.accessUntil) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <EmptyState title="No asset access recorded" />}
      </Card>

      <Card>
        <CardHeader><CardTitle>Subscriptions</CardTitle></CardHeader>
        {subscriptions.length ? (
          <Table aria-label="Subscriptions">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="pl-5">Offer ID</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col">Renews</TableHead>
                <TableHead scope="col">Access until</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {subscriptions.map((subscription) => (
                <TableRow key={subscription.offerId}>
                  <TableCell className="pl-5 font-mono text-xs">{subscription.offerId}</TableCell>
                  <TableCell><Badge variant="outline" className="capitalize">{readableValue(subscription.status)}</Badge></TableCell>
                  <TableCell>{subscription.renews === undefined ? "—" : subscription.renews ? "Yes" : "No"}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {subscription.accessUntil ? formatDateTime(subscription.accessUntil) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <EmptyState title="No subscriptions recorded" />}
      </Card>
    </>
  );
}

function RevokeSessionDialog({ session, accountId, onClose, onRevoked }: {
  session: AtaraxiaSession;
  accountId: string;
  onClose: () => void;
  onRevoked: () => void;
}) {
  const revoke = useRevokeAtaraxiaSession(accountId);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(fields: FormData) {
    setError(null);
    const input = ataraxiaSessionRevokeInputSchema.safeParse({ reason: fieldText(fields, "reason") });
    if (!input.success) return setError(validationMessage(input.error));
    revoke.mutate({ ref: session.ref, input: input.data }, {
      onSuccess: onRevoked,
      onError: (error) => setError(ataraxiaErrorMessage(error)),
    });
  }

  return (
    <AtaraxiaFormDialog
      title="Revoke asset session"
      description={`Revoke masked session ${session.ref}. Active downloads fail closed on their next request.`}
      submitLabel="Revoke session"
      destructive
      pending={revoke.isPending}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <FormField htmlFor="ataraxia-revoke-reason" label="Operator reason">
        <Textarea id="ataraxia-revoke-reason" name="reason" required />
      </FormField>
    </AtaraxiaFormDialog>
  );
}

function CustomerSessions({ accountId, onRevoked }: {
  accountId: string;
  onRevoked: () => void;
}) {
  const sessions = useQuery(ataraxiaSessionsQueryOptions(accountId));
  const [revoking, setRevoking] = useState<AtaraxiaSession | null>(null);
  const rows = sessions.data?.items ?? [];

  return (
    <AtaraxiaQueryState query={sessions}>
      <Card>
        <CardHeader><CardTitle>Asset sessions</CardTitle></CardHeader>
        {rows.length ? (
          <Table aria-label="Customer asset sessions">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="pl-5">Masked reference</TableHead>
                <TableHead scope="col">Created</TableHead>
                <TableHead scope="col">Expires</TableHead>
                <TableHead scope="col">Revoked</TableHead>
                <TableHead scope="col">State</TableHead>
                <TableHead scope="col" className="pr-5 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((session) => (
                <TableRow key={session.ref}>
                  <TableCell className="pl-5 font-mono text-xs">{session.ref}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs tabular-nums">{formatDateTime(session.createdAt)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs tabular-nums">{formatDateTime(session.expiresAt)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs tabular-nums">
                    {session.revokedAt ? formatDateTime(session.revokedAt) : "—"}
                  </TableCell>
                  <TableCell><Badge variant="outline" className="capitalize">{readableValue(session.state)}</Badge></TableCell>
                  <TableCell className="pr-5 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={session.state === "revoked"}
                      onClick={() => setRevoking(session)}
                      aria-label={"Revoke session " + session.ref}
                    >
                      Revoke
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <EmptyState title="No asset sessions recorded" />}
      </Card>
      {revoking ? (
        <RevokeSessionDialog
          session={revoking}
          accountId={accountId}
          onClose={() => setRevoking(null)}
          onRevoked={() => {
            setRevoking(null);
            onRevoked();
          }}
        />
      ) : null}
    </AtaraxiaQueryState>
  );
}

function CustomerLibrary({ accountId }: { accountId: string }) {
  const library = useQuery(ataraxiaLibraryQueryOptions(accountId));
  const refresh = useRefreshAtaraxiaLibrary(accountId);
  const [grantOpen, setGrantOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const data = library.data;

  function handleRefresh() {
    setNotice(null);
    refresh.mutate(undefined, {
      onSuccess: () => setNotice("Customer evidence refreshed."),
    });
  }

  return (
    <AtaraxiaQueryState query={library}>
      {data ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="gap-3">
              <CardTitle>Verified library</CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={refresh.isPending} onClick={handleRefresh}>
                  {refresh.isPending ? "Refreshing evidence…" : "Refresh evidence"}
                </Button>
                <Button type="button" disabled={refresh.isPending} onClick={() => {
                  setNotice(null);
                  refresh.reset();
                  setGrantOpen(true);
                }}>
                  Support grant or revoke
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <AtaraxiaActionError error={refresh.error ? ataraxiaErrorMessage(refresh.error) : null} />
              {notice ? <p role="status" className="text-sm">{notice}</p> : null}
              <dl className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Commerce account ID</dt>
                  <dd className="mt-1 break-all font-mono text-xs">{data.commerceAccountId}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Identity subject</dt>
                  <dd className="mt-1 break-all font-mono text-xs">{data.identitySubject || "—"}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">RevenueCat app user ID</dt>
                  <dd className="mt-1 break-all font-mono text-xs">{data.revenueCatAppUserId || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Account tier</dt>
                  <dd className="mt-1 text-sm capitalize">{readableValue(data.accountTier) || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Manifest revision</dt>
                  <dd className="mt-1 text-sm tabular-nums">{formatNumber(data.manifestRevision)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Verified at</dt>
                  <dd className="mt-1 text-sm tabular-nums">
                    {data.verifiedAt ? formatDateTime(data.verifiedAt) : "Pending verification"}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
          <LibraryAccess assetAccess={data.assetAccess} subscriptions={data.subscriptions} />
          <CustomerSessions accountId={accountId} onRevoked={() => setNotice("Asset session revoked.")} />
          {grantOpen ? (
            <AtaraxiaGrantDialog
              accountId={accountId}
              onClose={() => setGrantOpen(false)}
              onSaved={(action) => {
                setGrantOpen(false);
                setNotice(action === "grant" ? "Support access granted." : "Support access revoked.");
              }}
            />
          ) : null}
        </div>
      ) : null}
    </AtaraxiaQueryState>
  );
}

export function AtaraxiaLibraryPage() {
  const [search, setSearch] = useState("");
  const [accountId, setAccountId] = useState<string | null>(null);
  const pagination = useAtaraxiaCursor();
  const customers = useQuery(ataraxiaCustomersQueryOptions({ query: search, cursor: pagination.cursor }));
  const rows = customers.data?.items ?? [];

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(fieldText(new FormData(event.currentTarget), "query"));
    pagination.reset();
  }

  return (
    <div className="animate-in space-y-6">
      <PageHeader eyebrow="Ataraxia" title="Customer library support" />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(18rem,1fr)_minmax(0,2fr)]">
        <section aria-label="Customer directory" className="min-w-0 space-y-3">
          <form role="search" aria-label="Customers" onSubmit={handleSearch}>
            <FormField label="Search customers" htmlFor="ataraxia-customer-search">
              <div className="flex gap-2">
                <Input id="ataraxia-customer-search" name="query" type="search" maxLength={254} />
                <Button type="submit" variant="outline">Search</Button>
              </div>
            </FormField>
          </form>
          <AtaraxiaQueryState query={customers}>
            <Card>
              {rows.length ? (
                <ul aria-label="Customers" className="max-h-72 divide-y divide-border overflow-y-auto scrollbar-thin">
                  {rows.map((customer) => (
                    <li key={customer.commerceAccountId} className="p-1">
                      <Button
                        type="button"
                        variant="ghost"
                        aria-controls="ataraxia-customer-library"
                        aria-pressed={accountId === customer.commerceAccountId}
                        className={cn(
                          "h-auto w-full justify-between whitespace-normal text-left",
                          accountId === customer.commerceAccountId && "bg-accent text-accent-foreground",
                        )}
                        onClick={() => setAccountId(customer.commerceAccountId)}
                      >
                        <span className="min-w-0 break-all font-mono text-xs">{customer.commerceAccountId}</span>
                        <Badge variant="outline" className="shrink-0 capitalize">{readableValue(customer.accountTier) || "Unknown"}</Badge>
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title={search ? "No customers match this search" : "No customer accounts"} />}
              <AtaraxiaPagination
                cursor={pagination.cursor}
                nextCursor={customers.data?.nextCursor ?? null}
                onPrevious={pagination.previous}
                onNext={pagination.next}
              />
            </Card>
          </AtaraxiaQueryState>
        </section>

        <section id="ataraxia-customer-library" aria-label="Customer library" className="min-w-0">
          {accountId ? <CustomerLibrary key={accountId} accountId={accountId} /> : (
            <Card>
              <EmptyState title="Select a customer" description="Choose an account to inspect its verified library." />
            </Card>
          )}
        </section>
      </div>
    </div>
  );
}
