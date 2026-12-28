import type { ReactNode } from "react";

import { ErrorState, LoadingRows, PendingGatewayState } from "@/components/common/async-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { isGatewayFeatureMissing } from "@/platform/api/client";

import { ataraxiaErrorMessage } from "../lib/ataraxia-format";

export function AtaraxiaQueryState({
  query,
  children,
}: {
  query: { isPending: boolean; isError: boolean; error: Error | null; refetch: () => Promise<unknown> };
  children: ReactNode;
}) {
  if (query.isPending) return <LoadingRows />;
  if (query.isError) {
    return (
      <Card>
        {isGatewayFeatureMissing(query.error) ? (
          <PendingGatewayState
            title="Ataraxia gateway feature pending"
            description="This view will be available when the gateway exposes its Ataraxia endpoint."
          />
        ) : (
          <ErrorState
            message={ataraxiaErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        )}
      </Card>
    );
  }

  return children;
}

export function AtaraxiaPagination({
  cursor,
  nextCursor,
  onPrevious,
  onNext,
}: {
  cursor?: string;
  nextCursor: string | null;
  onPrevious: () => void;
  onNext: (cursor: string) => void;
}) {
  if (!cursor && !nextCursor) return null;

  return (
    <nav aria-label="Page controls" className="flex flex-wrap justify-end gap-2 border-t border-border p-3">
      <Button type="button" variant="outline" size="sm" disabled={!cursor} onClick={onPrevious}>
        Previous page
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!nextCursor || nextCursor === cursor}
        onClick={() => { if (nextCursor) onNext(nextCursor); }}
      >
        Next page
      </Button>
    </nav>
  );
}

export function AtaraxiaActionError({ error }: { error: string | null | undefined }) {
  if (!error) return null;

  return (
    <p role="alert" className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">
      {error}
    </p>
  );
}

