import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Upload } from "lucide-react";

import {
  ataraxiaCreateBuildInputSchema,
  ataraxiaReleaseMetadataSchema,
  ataraxiaResourceIdSchema,
  type AtaraxiaRelease,
  type AtaraxiaReleaseVerification,
  type AtaraxiaSource,
} from "@shared/admin-api";

import { EmptyState } from "@/components/common/async-state";
import { FormField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime, formatNumber } from "@/lib/format";

import { AtaraxiaFormDialog } from "../components/ataraxia-form-dialog";
import {
  AtaraxiaActionError,
  AtaraxiaPagination,
  AtaraxiaQueryState,
} from "../components/ataraxia-query-state";
import { useAtaraxiaCursor } from "../hooks/use-ataraxia-cursor";
import { ataraxiaErrorMessage, fieldText, readableValue, validationMessage } from "../lib/ataraxia-format";
import {
  useStartAtaraxiaBuild,
  useUploadAtaraxiaPreview,
  useUploadAtaraxiaRelease,
  useVerifyAtaraxiaRelease,
} from "../mutations/ataraxia.mutations";
import {
  ataraxiaBuildQueryOptions,
  ataraxiaReleasesQueryOptions,
  ataraxiaSourcesQueryOptions,
} from "../queries/ataraxia.queries";

function ReleaseUploadDialog({ onClose, onUploaded }: {
  onClose: () => void;
  onUploaded: (message: string) => void;
}) {
  const upload = useUploadAtaraxiaRelease();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(fields: FormData) {
    setError(null);
    const assetId = ataraxiaResourceIdSchema.safeParse(fieldText(fields, "assetId"));
    const archive = fields.get("archive");
    const metadata = ataraxiaReleaseMetadataSchema.safeParse({
      contentVersion: Number(fieldText(fields, "contentVersion")),
      packSchemaVersion: Number(fieldText(fields, "packSchemaVersion")),
      minAppVersionCode: Number(fieldText(fields, "minAppVersionCode")),
      qaNotes: fieldText(fields, "qaNotes"),
      rightsSource: fieldText(fields, "rightsSource"),
    });
    if (!assetId.success) return setError("Enter a valid catalog asset ID.");
    if (!(archive instanceof File) || !archive.size || !archive.name.toLowerCase().endsWith(".zip")) {
      return setError("Choose a non-empty ZIP archive.");
    }
    if (!metadata.success) return setError(validationMessage(metadata.error));

    upload.mutate({ assetId: assetId.data, file: archive, metadata: metadata.data }, {
      onSuccess: (release) => onUploaded(`Uploaded ${release.assetId} version ${release.contentVersion}.`),
      onError: (error) => setError(ataraxiaErrorMessage(error)),
    });
  }

  return (
    <AtaraxiaFormDialog
      title="Upload ZIP release"
      description="Each uploaded version is immutable. Use a new content version for a changed archive."
      submitLabel="Upload release"
      pending={upload.isPending}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <FormField htmlFor="ataraxia-release-asset" label="Catalog asset ID">
        <Input id="ataraxia-release-asset" name="assetId" className="font-mono" required />
      </FormField>
      <FormField htmlFor="ataraxia-release-archive" label="ZIP archive">
        <Input id="ataraxia-release-archive" name="archive" type="file" accept=".zip,application/zip" required />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField htmlFor="ataraxia-release-version" label="Content version">
          <Input id="ataraxia-release-version" name="contentVersion" type="number" min="1" required />
        </FormField>
        <FormField htmlFor="ataraxia-release-schema" label="Pack schema version">
          <Input id="ataraxia-release-schema" name="packSchemaVersion" type="number" min="1" defaultValue="1" required />
        </FormField>
        <FormField htmlFor="ataraxia-release-app" label="Min. app version code">
          <Input id="ataraxia-release-app" name="minAppVersionCode" type="number" min="1" required />
        </FormField>
      </div>
      <FormField htmlFor="ataraxia-release-qa" label="QA notes">
        <Textarea id="ataraxia-release-qa" name="qaNotes" />
      </FormField>
      <FormField htmlFor="ataraxia-release-rights" label="Rights source">
        <Input id="ataraxia-release-rights" name="rightsSource" />
      </FormField>
    </AtaraxiaFormDialog>
  );
}

function PreviewUploadDialog({ onClose, onUploaded }: {
  onClose: () => void;
  onUploaded: (path: string) => void;
}) {
  const upload = useUploadAtaraxiaPreview();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(fields: FormData) {
    setError(null);
    const id = ataraxiaResourceIdSchema.safeParse(fieldText(fields, "mediaId"));
    const file = fields.get("file");
    if (!id.success) return setError("Enter a valid media ID, such as chair-preview.webp.");
    if (!(file instanceof File) || !file.size) return setError("Choose a preview file.");
    if (file.type === "image/jpeg" || file.type === "image/png" || file.type === "image/webp") {
      if (file.size > 4_000_000) return setError("Images must be at most 4,000,000 bytes.");
    } else if (file.type === "model/gltf-binary" || file.name.toLowerCase().endsWith(".glb")) {
      if (file.size > 6_000_000) return setError("GLB previews must be at most 6,000,000 bytes.");
    }

    upload.mutate({ mediaId: id.data, file }, {
      onSuccess: (preview) => onUploaded(preview.path),
      onError: (error) => setError(ataraxiaErrorMessage(error)),
    });
  }

  return (
    <AtaraxiaFormDialog
      title="Upload preview"
      description="Use the returned path in the asset or offer’s preview fields. Images are capped at 4 MB and optimized GLB previews at 6 MB."
      submitLabel="Upload preview"
      pending={upload.isPending}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <FormField htmlFor="ataraxia-preview-id" label="Media ID" hint="Include the file extension, for example chair-preview.webp or mika-preview.glb.">
        <Input id="ataraxia-preview-id" name="mediaId" required className="font-mono" />
      </FormField>
      <FormField htmlFor="ataraxia-preview-file" label="Preview file">
        <Input
          id="ataraxia-preview-file"
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,model/gltf-binary,.glb"
          required
        />
      </FormField>
    </AtaraxiaFormDialog>
  );
}

function BuildDialog({ source, onClose, onStarted }: {
  source: AtaraxiaSource;
  onClose: () => void;
  onStarted: (buildId: string) => void;
}) {
  const start = useStartAtaraxiaBuild();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(fields: FormData) {
    setError(null);
    const assetId = ataraxiaResourceIdSchema.safeParse(fieldText(fields, "assetId"));
    const input = ataraxiaCreateBuildInputSchema.safeParse({
      sourceId: source.sourceId,
      contentVersion: Number(fieldText(fields, "contentVersion")),
    });
    if (!assetId.success) return setError("Enter a valid catalog asset ID.");
    if (!input.success) return setError(validationMessage(input.error));

    start.mutate({ assetId: assetId.data, input: input.data }, {
      onSuccess: (accepted) => onStarted(accepted.buildId),
      onError: (error) => setError(ataraxiaErrorMessage(error)),
    });
  }

  return (
    <AtaraxiaFormDialog
      title="Validate source build"
      description={`Start an asynchronous build from approved source ${source.sourceId}. Publication stays separate.`}
      submitLabel="Start build"
      pending={start.isPending}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <FormField htmlFor="ataraxia-build-asset" label="Catalog asset ID">
        <Input id="ataraxia-build-asset" name="assetId" required className="font-mono" />
      </FormField>
      <FormField htmlFor="ataraxia-build-version" label="Content version">
        <Input id="ataraxia-build-version" name="contentVersion" type="number" min="1" required />
      </FormField>
      <dl className="grid gap-2 rounded-md border border-border bg-muted/40 p-3 text-xs">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Source</dt>
          <dd className="font-mono">{source.sourceId}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">SHA-256</dt>
          <dd className="break-all font-mono">{source.sha256}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">XML / rights / encryption</dt>
          <dd>{readableValue(source.xmlStatus)} · {source.rightsCleared ? "cleared" : "unresolved"} · {readableValue(source.encryptionStatus)}</dd>
        </div>
      </dl>
    </AtaraxiaFormDialog>
  );
}

function BuildStatus({ buildId }: { buildId: string }) {
  const build = useQuery(ataraxiaBuildQueryOptions(buildId));
  return (
    <AtaraxiaQueryState query={build}>
      {build.data ? (
        <Card className="p-4 sm:p-5">
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Build</dt>
              <dd className="mt-1 break-all font-mono text-xs">{build.data.buildId}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Status</dt>
              <dd className="mt-1"><Badge variant="outline" className="capitalize">{readableValue(build.data.status)}</Badge></dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Asset / version</dt>
              <dd className="mt-1 break-all font-mono text-xs">{build.data.assetId} · v{build.data.contentVersion}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">XML / rights / encryption</dt>
              <dd className="mt-1 text-xs">
                {readableValue(build.data.xmlStatus ?? "pending")} · {build.data.rightsCleared === true ? "cleared" : build.data.rightsCleared === false ? "unresolved" : "pending"} · {readableValue(build.data.encryptionStatus ?? "unknown")}
              </dd>
            </div>
            <div className="min-w-0 sm:col-span-2">
              <dt className="text-xs text-muted-foreground">SHA-256</dt>
              <dd className="mt-1 break-all font-mono text-xs">{build.data.sha256 ?? "Pending"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Archive / expanded bytes</dt>
              <dd className="mt-1 text-xs tabular-nums">
                {build.data.archiveBytes ? formatNumber(build.data.archiveBytes) : "—"} / {build.data.expandedBytes ? formatNumber(build.data.expandedBytes) : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Unresolved mappings</dt>
              <dd className="mt-1 text-xs">{build.data.unresolvedMappings.length ? build.data.unresolvedMappings.join(", ") : "None"}</dd>
            </div>
          </dl>
          {build.data.failureMessage || build.data.failureCode ? (
            <p role="alert" className="mt-4 rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {build.data.failureCode ? build.data.failureCode + ": " : ""}{build.data.failureMessage ?? "Build validation failed."}
            </p>
          ) : null}
        </Card>
      ) : null}
    </AtaraxiaQueryState>
  );
}

function SourceInventory({ onBuild }: { onBuild: (source: AtaraxiaSource) => void }) {
  const pagination = useAtaraxiaCursor();
  const sources = useQuery(ataraxiaSourcesQueryOptions(pagination.cursor));
  return (
    <AtaraxiaQueryState query={sources}>
      <Card>
        {sources.data?.items.length ? (
          <Table aria-label="Sanitized source inventory">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="pl-5">Source</TableHead>
                <TableHead scope="col">Format / size</TableHead>
                <TableHead scope="col">Digest</TableHead>
                <TableHead scope="col">Rights</TableHead>
                <TableHead scope="col">XML</TableHead>
                <TableHead scope="col">Unresolved mappings</TableHead>
                <TableHead scope="col">Encryption</TableHead>
                <TableHead scope="col" className="pr-5 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sources.data.items.map((source) => (
                <TableRow key={source.sourceId}>
                  <TableCell className="pl-5">
                    <div className="font-mono text-xs">{source.sourceId}</div>
                    <div className="text-xs text-muted-foreground">{formatDateTime(source.updatedAt)}</div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    <div className="uppercase">{source.format}</div>
                    <div className="tabular-nums text-muted-foreground">{formatNumber(source.bytes)} B</div>
                  </TableCell>
                  <TableCell className="max-w-48 break-all font-mono text-[11px]">{source.sha256}</TableCell>
                  <TableCell className="min-w-28 text-xs">
                    <div>{source.rightsCleared ? "Cleared" : "Unresolved"}</div>
                    <div className="text-muted-foreground">{source.rightsSource || "—"}</div>
                  </TableCell>
                  <TableCell><Badge variant="outline" className="capitalize">{readableValue(source.xmlStatus)}</Badge></TableCell>
                  <TableCell className="min-w-32 text-xs">
                    {source.unresolvedMappings.length ? source.unresolvedMappings.join(", ") : "—"}
                  </TableCell>
                  <TableCell><Badge variant="outline" className="capitalize">{readableValue(source.encryptionStatus)}</Badge></TableCell>
                  <TableCell className="pr-5 text-right">
                    <Button type="button" variant="outline" size="sm" onClick={() => onBuild(source)} aria-label={"Build " + source.sourceId}>
                      Build
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <EmptyState title="No approved source inventory" />}
        <AtaraxiaPagination
          cursor={pagination.cursor}
          nextCursor={sources.data?.nextCursor ?? null}
          onPrevious={pagination.previous}
          onNext={pagination.next}
        />
      </Card>
    </AtaraxiaQueryState>
  );
}

function ReleaseVerificationSummary({ summary }: { summary: AtaraxiaReleaseVerification }) {
  return (
    <Card className="p-4 sm:p-5">
      <div role="status" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">Encrypted archive verified</h2>
          <Badge variant="outline">{summary.cacheHit ? "Cache hit" : "Fetched"}</Badge>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <dt className="text-xs text-muted-foreground">Release</dt>
            <dd className="mt-1 break-all font-mono text-xs">
              {summary.assetId} · v{summary.contentVersion}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Verify count</dt>
            <dd className="mt-1 tabular-nums text-xs">{summary.verifyCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">ZIP / encrypted bytes</dt>
            <dd className="mt-1 tabular-nums text-xs">
              {formatNumber(summary.zipBytes)} / {formatNumber(summary.encryptedBytes)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Entries / expanded bytes</dt>
            <dd className="mt-1 tabular-nums text-xs">
              {formatNumber(summary.entryCount)} / {formatNumber(summary.expandedBytes)}
            </dd>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs text-muted-foreground">ZIP SHA-256</dt>
            <dd className="mt-1 break-all font-mono text-xs">{summary.sha256}</dd>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs text-muted-foreground">Encrypted SHA-256</dt>
            <dd className="mt-1 break-all font-mono text-xs">{summary.encryptedSha256}</dd>
          </div>
        </dl>
        <p className="text-xs text-muted-foreground">
          Verified {formatDateTime(summary.verifiedAt)} · format {summary.format}
        </p>
      </div>
    </Card>
  );
}

export function AtaraxiaReleasesPage() {
  const pagination = useAtaraxiaCursor();
  const releases = useQuery(ataraxiaReleasesQueryOptions({ cursor: pagination.cursor }));
  const verify = useVerifyAtaraxiaRelease();
  const [dialog, setDialog] = useState<"release" | "preview" | null>(null);
  const [buildSource, setBuildSource] = useState<AtaraxiaSource | null>(null);
  const [buildId, setBuildId] = useState("");
  const [result, setResult] = useState<{ message: string; path?: string } | null>(null);
  const [verification, setVerification] = useState<AtaraxiaReleaseVerification | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  function handleVerifyRelease(release: AtaraxiaRelease) {
    setVerification(null);
    setVerifyError(null);
    verify.mutate(
      { assetId: release.assetId, contentVersion: release.contentVersion },
      {
        onSuccess: (summary) => setVerification(summary),
        onError: (error) => setVerifyError(ataraxiaErrorMessage(error)),
      },
    );
  }

  return (
    <div className="animate-in space-y-6">
      <PageHeader
        eyebrow="Ataraxia"
        title="Releases"
        description="Upload immutable ZIP releases and storefront preview media."
        actions={
          <>
            <Button type="button" variant="outline" disabled={!releases.isSuccess} onClick={() => setDialog("preview")}>Upload preview</Button>
            <Button type="button" disabled={!releases.isSuccess} onClick={() => setDialog("release")}>
              <Upload aria-hidden /> Upload ZIP
            </Button>
          </>
        }
      />
      {result ? (
        <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">
          {result.message} {result.path ? <code className="break-all font-mono">{result.path}</code> : null}
        </p>
      ) : null}
      <AtaraxiaQueryState query={releases}>
        <Card>
          {releases.data?.items.length ? (
            <Table aria-label="Immutable asset releases">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className="pl-5">Asset</TableHead>
                  <TableHead scope="col">Version</TableHead>
                  <TableHead scope="col">Min. app code</TableHead>
                  <TableHead scope="col">Status</TableHead>
                  <TableHead scope="col">Archive bytes</TableHead>
                  <TableHead scope="col">QA & rights</TableHead>
                  <TableHead scope="col">Created</TableHead>
                  <TableHead scope="col" className="pr-5 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {releases.data.items.map((release) => {
                  const verifying =
                    verify.isPending &&
                    verify.variables?.assetId === release.assetId &&
                    verify.variables?.contentVersion === release.contentVersion;
                  return (
                    <TableRow key={release.assetId + "/" + release.contentVersion}>
                      <TableCell className="pl-5 font-mono text-xs">{release.assetId}</TableCell>
                      <TableCell className="tabular-nums">{release.contentVersion}</TableCell>
                      <TableCell className="tabular-nums">{release.minAppVersionCode}</TableCell>
                      <TableCell><Badge variant="outline" className="capitalize">{readableValue(release.status)}</Badge></TableCell>
                      <TableCell className="tabular-nums">{formatNumber(release.archiveBytes)}</TableCell>
                      <TableCell className="min-w-36 break-words">
                        <div>{release.qaNotes || "—"}</div>
                        <div className="text-xs text-muted-foreground">{release.rightsSource}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(release.createdAt)}</TableCell>
                      <TableCell className="pr-5 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={verify.isPending}
                          onClick={() => handleVerifyRelease(release)}
                          aria-label={"Verify encrypted archive for " + release.assetId + " version " + release.contentVersion}
                        >
                          {verifying ? "Verifying…" : "Verify"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : <EmptyState title="No releases uploaded" />}
          <AtaraxiaPagination cursor={pagination.cursor} nextCursor={releases.data?.nextCursor ?? null} onPrevious={pagination.previous} onNext={pagination.next} />
        </Card>
      </AtaraxiaQueryState>
      <AtaraxiaActionError error={verifyError} />
      {verification ? <ReleaseVerificationSummary summary={verification} /> : null}
      {dialog === "release" ? (
        <ReleaseUploadDialog onClose={() => setDialog(null)} onUploaded={(message) => {
          setResult({ message });
          setDialog(null);
          pagination.reset();
        }} />
      ) : null}
      {dialog === "preview" ? (
        <PreviewUploadDialog onClose={() => setDialog(null)} onUploaded={(path) => {
          setResult({ message: "Preview uploaded. Storefront path", path });
          setDialog(null);
        }} />
      ) : null}
      <section aria-labelledby="ataraxia-source-inventory" className="space-y-3">
        <div>
          <h2 id="ataraxia-source-inventory" className="text-sm font-semibold">Sanitized source inventory</h2>
          <p className="text-xs text-muted-foreground">
            Approved logical source IDs only. Bucket locations and URLs are never exposed.
          </p>
        </div>
        <SourceInventory onBuild={(source) => {
          setResult(null);
          setBuildSource(source);
        }} />
      </section>
      {buildId ? (
        <section aria-labelledby="ataraxia-build-status" className="space-y-3">
          <h2 id="ataraxia-build-status" className="text-sm font-semibold">Build status</h2>
          <BuildStatus buildId={buildId} />
        </section>
      ) : null}
      {buildSource ? (
        <BuildDialog
          source={buildSource}
          onClose={() => setBuildSource(null)}
          onStarted={(id) => {
            setBuildSource(null);
            setBuildId(id);
            setResult({ message: `Build ${id} started.` });
          }}
        />
      ) : null}
    </div>
  );
}
