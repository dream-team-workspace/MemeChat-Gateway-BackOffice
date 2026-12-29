import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  ataraxiaAnalyticsQuerySchema,
  type AtaraxiaAnalyticsTotals,
} from "@shared/admin-api";

import { EmptyState } from "@/components/common/async-state";
import { FormField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, formatNumber } from "@/lib/format";
import { ApiError } from "@/platform/api/client";

import { ataraxiaAnalyticsQueryOptions } from "../queries/ataraxia.queries";
import { fieldText, readableValue, validationMessage } from "../lib/ataraxia-format";
import { AtaraxiaActionError, AtaraxiaQueryState } from "./ataraxia-query-state";

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function defaultRange() {
  const to = new Date();
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - 6);
  return { from: isoDate(from), to: isoDate(to) };
}

function formatRate(rate: number | null | undefined) {
  return rate == null ? "—" : (rate * 100).toFixed(1) + "%";
}

function formatLatency(latencyMs: number | null | undefined) {
  return latencyMs == null ? "—" : formatNumber(Math.round(latencyMs)) + " ms";
}

function TotalsGrid({ totals, meta }: {
  totals: AtaraxiaAnalyticsTotals;
  meta: { consentCoverage?: number | null; ingestionLagSeconds?: number | null };
}) {
  const cards = [
    { label: "Requests", value: formatNumber(totals.requestsTotal) },
    { label: "Request error rate", value: formatRate(totals.requestErrorRate) },
    { label: "Latency p50", value: formatLatency(totals.latencyP50Ms) },
    { label: "Latency p95", value: formatLatency(totals.latencyP95Ms) },
    { label: "Delivered bytes", value: formatNumber(totals.bytesDelivered) },
    { label: "Upstream bytes read", value: formatNumber(totals.bytesReadUpstream) },
    { label: "Install success", value: formatRate(totals.installSuccessRate) },
    { label: "Mount success", value: formatRate(totals.mountSuccessRate) },
    { label: "Downloads 200 / 206 / 416", value: `${formatNumber(totals.downloads200)} / ${formatNumber(totals.downloads206)} / ${formatNumber(totals.downloads416)}` },
    { label: "Consent coverage", value: formatRate(meta.consentCoverage) },
    { label: "Ingestion lag", value: meta.ingestionLagSeconds == null ? "—" : formatNumber(meta.ingestionLagSeconds) + " s" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {cards.map(({ label, value }) => (
        <Card key={label} className="p-4">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 wrap-break-word text-base font-semibold tabular-nums">{value}</dd>
        </Card>
      ))}
    </dl>
  );
}

export function AtaraxiaAnalyticsPanel() {
  const initial = defaultRange();
  const [draft, setDraft] = useState({ ...initial, release: "", renderer: "", outcome: "" });
  const [applied, setApplied] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const analytics = useQuery(ataraxiaAnalyticsQueryOptions(applied));

  function handleApply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const fields = new FormData(event.currentTarget);
    const parsed = ataraxiaAnalyticsQuerySchema.safeParse({
      from: fieldText(fields, "from"),
      to: fieldText(fields, "to"),
      interval: "day",
      release: fieldText(fields, "release") || undefined,
      renderer: fieldText(fields, "renderer") || undefined,
      outcome: fieldText(fields, "outcome") || undefined,
    });
    if (!parsed.success) {
      setError(validationMessage(parsed.error));
      return;
    }
    setDraft({
      from: parsed.data.from,
      to: parsed.data.to,
      release: parsed.data.release ?? "",
      renderer: parsed.data.renderer ?? "",
      outcome: parsed.data.outcome ?? "",
    });
    setApplied({
      from: parsed.data.from,
      to: parsed.data.to,
      ...(parsed.data.release ? { release: parsed.data.release } : {}),
      ...(parsed.data.renderer ? { renderer: parsed.data.renderer } : {}),
      ...(parsed.data.outcome ? { outcome: parsed.data.outcome } : {}),
    });
  }

  const unavailable = analytics.isError &&
    analytics.error instanceof ApiError &&
    (analytics.error.status === 503 || analytics.error.code === "STORE_UNAVAILABLE");

  return (
    <section aria-labelledby="ataraxia-delivery-analytics" className="space-y-3">
      <div>
        <h2 id="ataraxia-delivery-analytics" className="text-sm font-semibold">Delivery analytics</h2>
        <p className="text-xs text-muted-foreground">
          Durable daily buckets. Ranges are capped at 31 days; empty, delayed, missing-sample and unavailable data are labelled separately.
        </p>
      </div>
      <Card>
        <form onSubmit={handleApply} className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-6">
          <FormField htmlFor="ataraxia-analytics-from" label="From (UTC)">
            <Input id="ataraxia-analytics-from" name="from" type="date" defaultValue={draft.from} required />
          </FormField>
          <FormField htmlFor="ataraxia-analytics-to" label="To (UTC)">
            <Input id="ataraxia-analytics-to" name="to" type="date" defaultValue={draft.to} required />
          </FormField>
          <FormField htmlFor="ataraxia-analytics-release" label="Release">
            <Input id="ataraxia-analytics-release" name="release" defaultValue={draft.release} maxLength={64} placeholder="Any release" />
          </FormField>
          <FormField htmlFor="ataraxia-analytics-renderer" label="Renderer">
            <Input id="ataraxia-analytics-renderer" name="renderer" defaultValue={draft.renderer} maxLength={64} placeholder="Any renderer" />
          </FormField>
          <FormField htmlFor="ataraxia-analytics-outcome" label="Outcome">
            <Input id="ataraxia-analytics-outcome" name="outcome" defaultValue={draft.outcome} maxLength={64} placeholder="Any outcome" />
          </FormField>
          <div className="flex items-end">
            <Button type="submit" variant="outline" className="w-full">Apply filters</Button>
          </div>
        </form>
        {error ? <div className="px-4 pb-4"><AtaraxiaActionError error={error} /></div> : null}
      </Card>

      {unavailable ? (
        <Card>
          <EmptyState
            title="Analytics unavailable"
            description="The gateway analytics store is temporarily unavailable. Delivery and audit data remain unaffected."
          />
        </Card>
      ) : (
        <AtaraxiaQueryState query={analytics}>
          {analytics.data ? (
            <div className="space-y-4">
              {analytics.data.meta.delayed ? (
                <p role="status" className="rounded-md border border-warning/20 bg-warning/5 px-3 py-2 text-xs text-warning">
                  Analytics ingestion is delayed{analytics.data.meta.ingestionLagSeconds != null ? ` by about ${formatNumber(analytics.data.meta.ingestionLagSeconds)} seconds` : ""}. Recent events may be missing.
                </p>
              ) : null}
              {analytics.data.meta.missingSamples ? (
                <p role="status" className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
                  Some samples are missing for this range. Rates use reported terminal attempts only.
                </p>
              ) : null}
              <TotalsGrid totals={analytics.data.totals} meta={analytics.data.meta} />
              <Card>
                <CardHeader>
                  <CardTitle>
                    Daily buckets · {analytics.data.from} to {analytics.data.to}
                  </CardTitle>
                </CardHeader>
                {analytics.data.buckets.length ? (
                  <Table aria-label="Ataraxia daily analytics buckets">
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col" className="pl-5">Bucket (UTC)</TableHead>
                        <TableHead scope="col">Release</TableHead>
                        <TableHead scope="col">Renderer</TableHead>
                        <TableHead scope="col">Outcome</TableHead>
                        <TableHead scope="col">Requests</TableHead>
                        <TableHead scope="col">Error rate</TableHead>
                        <TableHead scope="col">p50 / p95</TableHead>
                        <TableHead scope="col">Delivered bytes</TableHead>
                        <TableHead scope="col">Install / mount success</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {analytics.data.buckets.map((bucket, index) => (
                        <TableRow key={bucket.bucketStart + ":" + index}>
                          <TableCell className="whitespace-nowrap pl-5 text-xs tabular-nums">
                            {formatDateTime(bucket.bucketStart)}
                          </TableCell>
                          <TableCell className="font-mono text-xs">{bucket.release || "—"}</TableCell>
                          <TableCell>{bucket.renderer ? readableValue(bucket.renderer) : "—"}</TableCell>
                          <TableCell>{bucket.outcome ? readableValue(bucket.outcome) : "—"}</TableCell>
                          <TableCell className="tabular-nums">{formatNumber(bucket.requestsTotal)}</TableCell>
                          <TableCell className="tabular-nums">{formatRate(bucket.requestErrorRate)}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs tabular-nums">
                            {formatLatency(bucket.latencyP50Ms)} / {formatLatency(bucket.latencyP95Ms)}
                          </TableCell>
                          <TableCell className="tabular-nums">{formatNumber(bucket.bytesDelivered)}</TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {formatRate(bucket.installSuccessRate)} / {formatRate(bucket.mountSuccessRate)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <EmptyState
                    title="No analytics events in range"
                    description="Try a wider date range or clear the release, renderer, and outcome filters."
                  />
                )}
              </Card>
            </div>
          ) : null}
        </AtaraxiaQueryState>
      )}
      {analytics.data ? (
        <CardContent className="px-1 pt-0 text-[11px] text-muted-foreground">
          Raw analytics retention is seven days; daily aggregates are retained for 90 days.
        </CardContent>
      ) : null}
    </section>
  );
}
