import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  ataraxiaPublishInputSchema,
  ataraxiaRollbackInputSchema,
  type AtaraxiaRevision,
} from "@shared/admin-api";

import { EmptyState } from "@/components/common/async-state";
import { FormField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { ApiError } from "@/platform/api/client";

import { AtaraxiaFormDialog } from "../components/ataraxia-form-dialog";
import { AtaraxiaPagination, AtaraxiaQueryState } from "../components/ataraxia-query-state";
import { useAtaraxiaCursor } from "../hooks/use-ataraxia-cursor";
import { ataraxiaErrorMessage, fieldText, validationMessage } from "../lib/ataraxia-format";
import { usePublishAtaraxia, useRollbackAtaraxia } from "../mutations/ataraxia.mutations";
import { ataraxiaHealthQueryOptions, ataraxiaRevisionsQueryOptions } from "../queries/ataraxia.queries";

type RevisionAction = {
  expectedRevision: number;
  targetRevision?: number;
};

function RevisionDialog({
  action,
  onClose,
  onConflict,
  onSaved,
}: {
  action: RevisionAction;
  onClose: () => void;
  onConflict: () => void;
  onSaved: (revision: AtaraxiaRevision) => void;
}) {
  const publish = usePublishAtaraxia();
  const rollback = useRollbackAtaraxia();
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<{ reason: string; key: string } | null>(null);

  function handleSubmit(fields: FormData) {
    setError(null);
    const reason = fieldText(fields, "reason");
    if (attempt.current?.reason !== reason) {
      attempt.current = { reason, key: crypto.randomUUID() };
    }
    const input = {
      reason,
      expectedRevision: action.expectedRevision,
      idempotencyKey: attempt.current.key,
    };
    const handlers = {
      onSuccess: onSaved,
      onError: (error: Error) => {
        const message = ataraxiaErrorMessage(error);
        if (error instanceof ApiError && error.status === 409) {
          onConflict();
          setError(message + " Close this dialog and review the current revision before retrying.");
        } else {
          setError(message);
        }
      },
    };

    if (action.targetRevision !== undefined) {
      const parsed = ataraxiaRollbackInputSchema.safeParse({ ...input, targetRevision: action.targetRevision });
      if (parsed.success) rollback.mutate(parsed.data, handlers);
      else setError(validationMessage(parsed.error));
    } else {
      const parsed = ataraxiaPublishInputSchema.safeParse(input);
      if (parsed.success) publish.mutate(parsed.data, handlers);
      else setError(validationMessage(parsed.error));
    }
  }

  const isRollback = action.targetRevision !== undefined;
  return (
    <AtaraxiaFormDialog
      title={isRollback ? "Roll back storefront" : "Publish storefront"}
      description={isRollback
        ? `Restore the contents of revision ${action.targetRevision} as a new published revision.`
        : "Publish the current catalog and offers together as a new storefront revision."}
      submitLabel={isRollback ? "Roll back" : "Publish storefront"}
      destructive={isRollback}
      pending={publish.isPending || rollback.isPending}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <div className="flex justify-between gap-3 rounded-md border border-border bg-muted/40 p-3 text-sm">
        <span className="text-muted-foreground">Expected published revision</span>
        <span className="font-mono">{action.expectedRevision}</span>
      </div>
      <FormField htmlFor="ataraxia-revision-reason" label="Operator reason">
        <Textarea id="ataraxia-revision-reason" name="reason" required />
      </FormField>
    </AtaraxiaFormDialog>
  );
}

export function AtaraxiaPublishPage() {
  const pagination = useAtaraxiaCursor();
  const health = useQuery(ataraxiaHealthQueryOptions);
  const history = useQuery(ataraxiaRevisionsQueryOptions(pagination.cursor));
  const expectedRevision = health.isSuccess ? health.data.publishedRevision : undefined;
  const [action, setAction] = useState<RevisionAction | null>(null);
  const [saved, setSaved] = useState<AtaraxiaRevision | null>(null);

  return (
    <div className="animate-in space-y-6">
      <PageHeader
        eyebrow="Ataraxia"
        title="Publish & rollback"
        description="Publish an atomic storefront revision or restore an earlier snapshot."
        actions={
          <Button type="button" disabled={expectedRevision === undefined} onClick={() => {
            if (expectedRevision !== undefined) setAction({ expectedRevision });
          }}>
            Publish storefront
          </Button>
        }
      />
      {saved ? (
        <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">
          Published revision {saved.revision}{saved.rollbackOf ? ` from revision ${saved.rollbackOf}` : ""}.
        </p>
      ) : null}
      <AtaraxiaQueryState query={health}>
        {health.data ? (
          <Card>
            <CardHeader><CardTitle>Published storefront</CardTitle></CardHeader>
            {health.data.publishedRevision > 0 ? (
              <CardContent>
                <dl className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-muted-foreground">Revision</dt>
                    <dd className="mt-1 font-mono">{health.data.publishedRevision}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">ETag</dt>
                    <dd className="mt-1 break-all font-mono text-xs">{health.data.publishedEtag || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Published at</dt>
                    <dd className="mt-1 text-sm">{health.data.publishedAt ? formatDateTime(health.data.publishedAt) : "—"}</dd>
                  </div>
                </dl>
              </CardContent>
            ) : (
              <EmptyState title="No storefront revision published" />
            )}
          </Card>
        ) : null}
      </AtaraxiaQueryState>
      <section aria-labelledby="ataraxia-revision-history" className="space-y-3">
        <h2 id="ataraxia-revision-history" className="text-sm font-semibold">Revision history</h2>
        <AtaraxiaQueryState query={history}>
          <Card>
            {history.data?.items.length ? (
              <Table aria-label="Storefront revision history">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col" className="pl-5">Revision</TableHead>
                    <TableHead scope="col">Published</TableHead>
                    <TableHead scope="col">Actor</TableHead>
                    <TableHead scope="col">Reason</TableHead>
                    <TableHead scope="col">Assets / offers</TableHead>
                    <TableHead scope="col" className="pr-5 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.data.items.map((entry) => (
                    <TableRow key={entry.revision}>
                      <TableCell className="whitespace-nowrap pl-5 font-mono">
                        {entry.revision} {entry.revision === expectedRevision ? <Badge variant="outline">Current</Badge> : null}
                        {entry.rollbackOf ? <p className="text-xs text-muted-foreground">Restored {entry.rollbackOf}</p> : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">{formatDateTime(entry.publishedAt)}</TableCell>
                      <TableCell className="text-xs">{entry.actor}</TableCell>
                      <TableCell className="min-w-32">{entry.reason || "—"}</TableCell>
                      <TableCell className="tabular-nums">{entry.assetsCount} / {entry.offersCount}</TableCell>
                      <TableCell className="pr-5 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={expectedRevision === undefined || entry.revision >= expectedRevision}
                          aria-label={"Roll back to revision " + entry.revision}
                          onClick={() => {
                            if (expectedRevision !== undefined) setAction({ expectedRevision, targetRevision: entry.revision });
                          }}
                        >
                          Roll back
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <EmptyState title="No revision history" />}
            <AtaraxiaPagination cursor={pagination.cursor} nextCursor={history.data?.nextCursor ?? null} onPrevious={pagination.previous} onNext={pagination.next} />
          </Card>
        </AtaraxiaQueryState>
      </section>
      {action ? (
        <RevisionDialog action={action} onClose={() => setAction(null)} onConflict={() => void health.refetch()} onSaved={(revision) => {
          setSaved(revision);
          setAction(null);
          pagination.reset();
        }} />
      ) : null}
    </div>
  );
}
