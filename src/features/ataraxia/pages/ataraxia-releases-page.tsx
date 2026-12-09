import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Upload } from "lucide-react";

import { ataraxiaReleaseMetadataSchema, ataraxiaResourceIdSchema } from "@shared/admin-api";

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
import { AtaraxiaPagination, AtaraxiaQueryState } from "../components/ataraxia-query-state";
import { useAtaraxiaCursor } from "../hooks/use-ataraxia-cursor";
import { ataraxiaErrorMessage, fieldText, readableValue, validationMessage } from "../lib/ataraxia-format";
import { useUploadAtaraxiaPreview, useUploadAtaraxiaRelease } from "../mutations/ataraxia.mutations";
import { ataraxiaReleasesQueryOptions } from "../queries/ataraxia.queries";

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

    upload.mutate({ mediaId: id.data, file }, {
      onSuccess: (preview) => onUploaded(preview.path),
      onError: (error) => setError(ataraxiaErrorMessage(error)),
    });
  }

  return (
    <AtaraxiaFormDialog
      title="Upload preview"
      description="Use the returned path in the asset or offer’s preview fields."
      submitLabel="Upload preview"
      pending={upload.isPending}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <FormField htmlFor="ataraxia-preview-id" label="Media ID" hint="Include the file extension, for example chair-preview.webp.">
        <Input id="ataraxia-preview-id" name="mediaId" required className="font-mono" />
      </FormField>
      <FormField htmlFor="ataraxia-preview-file" label="Preview file">
        <Input id="ataraxia-preview-file" name="file" type="file" accept="image/jpeg,image/png,image/webp,video/mp4" required />
      </FormField>
    </AtaraxiaFormDialog>
  );
}

export function AtaraxiaReleasesPage() {
  const pagination = useAtaraxiaCursor();
  const releases = useQuery(ataraxiaReleasesQueryOptions({ cursor: pagination.cursor }));
  const [dialog, setDialog] = useState<"release" | "preview" | null>(null);
  const [result, setResult] = useState<{ message: string; path?: string } | null>(null);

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
                </TableRow>
              </TableHeader>
              <TableBody>
                {releases.data.items.map((release) => (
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
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : <EmptyState title="No releases uploaded" />}
          <AtaraxiaPagination cursor={pagination.cursor} nextCursor={releases.data?.nextCursor ?? null} onPrevious={pagination.previous} onNext={pagination.next} />
        </Card>
      </AtaraxiaQueryState>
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
    </div>
  );
}
