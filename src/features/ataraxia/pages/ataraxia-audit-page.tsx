import { useQuery } from "@tanstack/react-query";

import type { AtaraxiaHealth } from "@shared/admin-api";

import { EmptyState } from "@/components/common/async-state";
import { PageHeader } from "@/components/common/page-header";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, formatNumber } from "@/lib/format";

import { AtaraxiaAnalyticsPanel } from "../components/ataraxia-analytics-panel";
import { AtaraxiaPagination, AtaraxiaQueryState } from "../components/ataraxia-query-state";
import { useAtaraxiaCursor } from "../hooks/use-ataraxia-cursor";
import { readableValue } from "../lib/ataraxia-format";
import { ataraxiaAuditQueryOptions, ataraxiaHealthQueryOptions } from "../queries/ataraxia.queries";

function DeliveryHealth({ health }: { health: AtaraxiaHealth }) {
  const metrics = [
    { label: "Published revision", value: health.publishedRevision ? formatNumber(health.publishedRevision) : "Unpublished" },
    { label: "Storage mode", value: readableValue(health.storageMode) || "Unknown" },
    { label: "Downloads (200)", value: formatNumber(health.downloads200) },
    { label: "Downloads (206)", value: formatNumber(health.downloads206) },
    { label: "Download errors", value: formatNumber(health.downloadErrors) },
    { label: "Bytes served", value: formatNumber(health.bytesServed) },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 xl:grid-cols-3">
      {metrics.map(({ label, value }) => (
        <Card key={label} className="p-4 sm:p-5">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 wrap-break-word text-lg font-semibold tabular-nums sm:text-xl">{value}</dd>
        </Card>
      ))}
    </dl>
  );
}

export function AtaraxiaAuditPage() {
  const pagination = useAtaraxiaCursor();
  const health = useQuery(ataraxiaHealthQueryOptions);
  const audit = useQuery(ataraxiaAuditQueryOptions(pagination.cursor));
  const entries = audit.data?.items ?? [];

  return (
    <div className="animate-in space-y-6">
      <PageHeader eyebrow="Ataraxia" title="Delivery health & audit" />
      <section aria-labelledby="ataraxia-delivery-health" className="space-y-3">
        <h2 id="ataraxia-delivery-health" className="text-sm font-semibold">Delivery health</h2>
        <AtaraxiaQueryState query={health}>
          {health.data ? <DeliveryHealth health={health.data} /> : null}
        </AtaraxiaQueryState>
      </section>

      <AtaraxiaAnalyticsPanel />

      <section aria-labelledby="ataraxia-operator-audit" className="space-y-3">
        <h2 id="ataraxia-operator-audit" className="text-sm font-semibold">Operator audit log</h2>
        <AtaraxiaQueryState query={audit}>
          <Card>
            {entries.length ? (
              <Table aria-labelledby="ataraxia-operator-audit">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col" className="pl-5">Time</TableHead>
                    <TableHead scope="col">Actor</TableHead>
                    <TableHead scope="col">Action</TableHead>
                    <TableHead scope="col">Target</TableHead>
                    <TableHead scope="col" className="pr-5">Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap pl-5 text-xs tabular-nums">{formatDateTime(entry.createdAt)}</TableCell>
                      <TableCell className="text-xs">{entry.actor}</TableCell>
                      <TableCell className="whitespace-nowrap">{readableValue(entry.action)}</TableCell>
                      <TableCell>
                        <div className="text-xs text-muted-foreground">{readableValue(entry.targetType)}</div>
                        <div className="font-mono text-xs">{entry.targetId}</div>
                      </TableCell>
                      <TableCell className="min-w-32 pr-5">{entry.reason || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <EmptyState title="No operator audit entries" />}
            <AtaraxiaPagination
              cursor={pagination.cursor}
              nextCursor={audit.data?.nextCursor ?? null}
              onPrevious={pagination.previous}
              onNext={pagination.next}
            />
          </Card>
        </AtaraxiaQueryState>
      </section>
    </div>
  );
}
