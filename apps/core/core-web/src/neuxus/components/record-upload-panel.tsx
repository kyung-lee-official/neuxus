import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import {
  CheckCircle2,
  CircleAlert,
  FileJson,
  UploadCloud,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/state-panel";
import {
  ApiError,
  getLatestKnowledgeUpload,
  getRecordsEmbedStatus,
  getRecordsMapping,
  type KnowledgeUpload,
  RECORD_UPLOAD_MAX_BYTES,
  type RecordsEmbedJob,
  type RecordsEmbedMapping,
  saveRecordsMapping,
  startRecordsEmbed,
  subscribeRecordsEmbedEvents,
  UserQueryKey,
  uploadKnowledgeBaseFile,
} from "@/neuxus/lib/api";
import { formatDateTime } from "@/shared/lib/date-time";
import {
  createEmptyJsonMapping,
  JsonConversionPanel,
  type JsonFormat,
  type JsonMapping,
} from "./json-conversion-panel";
import { useNeuxusToken } from "./neuxus-shell";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

function detectFormat(filename: string): "json" | "jsonl" | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".jsonl")) return "jsonl";
  return null;
}

function formatLabel(filename: string): string {
  const format = detectFormat(filename);
  return format === "jsonl" ? "JSONL" : "JSON";
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const uploadSchema = z.object({
  file: z
    .custom<File | null>((value) => value === null || value instanceof File)
    .superRefine((value, ctx) => {
      if (!(value instanceof File)) {
        ctx.addIssue({
          code: "custom",
          message: "Choose a JSON or JSONL file.",
        });
        return;
      }
      if (!detectFormat(value.name)) {
        ctx.addIssue({
          code: "custom",
          message: "Use a .json or .jsonl file.",
        });
        return;
      }
      if (value.size === 0) {
        ctx.addIssue({ code: "custom", message: "The file is empty." });
        return;
      }
      if (value.size > RECORD_UPLOAD_MAX_BYTES) {
        ctx.addIssue({
          code: "custom",
          message: "The file must be 50 MB or smaller.",
        });
      }
    }),
});

type UploadValues = z.infer<typeof uploadSchema>;

function UploadForm({
  knowledgeBaseId,
  onUploaded,
}: {
  knowledgeBaseId: string;
  onUploaded?: () => void;
}) {
  const token = useNeuxusToken();
  const queryClient = useQueryClient();
  const [inputKey, setInputKey] = useState(0);
  const form = useForm<UploadValues>({
    resolver: zodResolver(uploadSchema),
    defaultValues: { file: null },
  });
  const selectedFile = form.watch("file");

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      uploadKnowledgeBaseFile({ apiKey: token, knowledgeBaseId, file }),
    onSuccess: async () => {
      form.setValue("file", null);
      form.clearErrors("file");
      setInputKey((key) => key + 1);
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.LatestKnowledgeUpload(knowledgeBaseId),
      });
      onUploaded?.();
    },
  });
  const busy = uploadMutation.isPending || form.formState.isSubmitting;

  function selectFile(file: File | null) {
    if (uploadMutation.isSuccess || uploadMutation.isError) {
      uploadMutation.reset();
    }
    form.setValue("file", file, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
  }

  const fileError = form.formState.errors.file?.message;

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => {
          if (values.file) uploadMutation.mutate(values.file);
        })}
      >
        <Controller
          control={form.control}
          name="file"
          render={({ field }) => (
            <div className="flex flex-col gap-3">
              <label
                htmlFor="record-upload-file"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  if (busy) return;
                  const file = event.dataTransfer.files?.[0] ?? null;
                  if (file) selectFile(file);
                }}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-border border-dashed bg-muted/10 px-4 py-8 text-center transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 hover:border-link/50 hover:bg-muted/20 motion-reduce:transition-none",
                  busy && "pointer-events-none opacity-60",
                  fileError && "border-destructive",
                )}
              >
                <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
                  <UploadCloud aria-hidden="true" className="size-5" />
                </span>
                <span className="font-medium text-sm">
                  Choose a JSON or JSONL file
                </span>
                <span className="text-muted-foreground text-xs">
                  One file, up to 50 MB
                </span>
                <input
                  key={inputKey}
                  id="record-upload-file"
                  ref={field.ref}
                  type="file"
                  accept=".json,.jsonl,application/json"
                  className="sr-only"
                  disabled={busy}
                  aria-describedby={
                    fileError ? "record-upload-file-error" : undefined
                  }
                  aria-invalid={Boolean(fileError)}
                  onBlur={field.onBlur}
                  onChange={(event) => {
                    selectFile(event.target.files?.[0] ?? null);
                    event.target.value = "";
                  }}
                />
              </label>

              {selectedFile ? (
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-muted/20 p-3.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                      <FileJson aria-hidden="true" className="size-4" />
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="break-all font-medium text-sm">
                        {selectedFile.name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {formatLabel(selectedFile.name)} ·{" "}
                        {formatFileSize(selectedFile.size)}
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      selectFile(null);
                      setInputKey((key) => key + 1);
                    }}
                  >
                    <X aria-hidden="true" />
                    Remove
                  </Button>
                </div>
              ) : null}

              {fileError ? (
                <p
                  id="record-upload-file-error"
                  role="alert"
                  className="m-0 text-destructive text-sm"
                >
                  {fileError}
                </p>
              ) : null}
            </div>
          )}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy || !selectedFile}>
            {busy ? "Uploading…" : "Upload file"}
          </Button>
          <span className="text-muted-foreground text-xs">
            The file is stored as-is; parsing and import are separate steps.
          </span>
        </div>
      </form>

      {uploadMutation.isError ? (
        <p
          role="alert"
          className="m-0 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-3 text-destructive text-sm leading-relaxed"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{errorMessage(uploadMutation.error)}</span>
        </p>
      ) : null}

      {uploadMutation.data ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-ok/30 bg-ok/5 p-4"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-ok"
            />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="m-0 font-medium text-sm">File uploaded</p>
              <p className="m-0 break-all text-muted-foreground text-sm">
                {uploadMutation.data.filename} ·{" "}
                {formatLabel(uploadMutation.data.filename)} ·{" "}
                {formatFileSize(uploadMutation.data.sizeBytes)}
              </p>
            </div>
          </div>
          <dl className="m-0 grid gap-2 rounded-lg border border-border/70 bg-background/40 p-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="m-0 text-muted-foreground">Upload ID</dt>
              <dd className="m-0 break-all font-mono">
                {uploadMutation.data.id}
              </dd>
            </div>
            <div>
              <dt className="m-0 text-muted-foreground">Uploaded</dt>
              <dd className="m-0 font-mono">
                {formatDateTime(uploadMutation.data.createdAt)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="m-0 text-muted-foreground">SHA-256</dt>
              <dd className="m-0 break-all font-mono">
                {uploadMutation.data.sha256}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}
    </div>
  );
}

export function RecordUploadCard({
  knowledgeBaseId,
  onUploaded,
  onCancel,
}: {
  knowledgeBaseId: string;
  onUploaded?: () => void;
  onCancel?: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle className="text-lg">Upload records file</CardTitle>
            <CardDescription>
              Upload one JSON or JSONL file (up to 50 MB) to{" "}
              <span className="font-mono text-xs">{knowledgeBaseId}</span>. This
              replaces the previously uploaded file for this knowledge base.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/neuxus/learn/json-to-markdown">Conversion guide</Link>
            </Button>
            {onCancel ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onCancel}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <UploadForm knowledgeBaseId={knowledgeBaseId} onUploaded={onUploaded} />
      </CardContent>
    </Card>
  );
}

const PHASE_LABEL: Record<string, string> = {
  load: "Loading source",
  convert: "Converting records",
  embed: "Embedding records",
  commit: "Saving snapshot",
};

function isActiveJob(job: RecordsEmbedJob | null): boolean {
  return job?.status === "queued" || job?.status === "processing";
}

function jobPercent(job: RecordsEmbedJob): number {
  if (job.status === "succeeded") return 100;
  if (job.total <= 0) return 0;
  return Math.min(100, Math.round((job.processed / job.total) * 100));
}

function InlineError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="m-0 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-3 text-destructive text-sm leading-relaxed"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

function toEmbedMapping(mapping: JsonMapping): RecordsEmbedMapping {
  return {
    recordPath: mapping.recordPath,
    idPath: mapping.idPath,
    titlePath: mapping.titlePath,
    tagsPath: mapping.tagsPath,
    localePath: mapping.localePath,
    sections: mapping.sections.map((section) => ({
      heading: section.heading,
      path: section.path,
    })),
  };
}

function fromEmbedMapping(mapping: RecordsEmbedMapping): JsonMapping {
  return {
    recordPath: mapping.recordPath,
    idPath: mapping.idPath,
    titlePath: mapping.titlePath,
    tagsPath: mapping.tagsPath,
    localePath: mapping.localePath,
    sections: mapping.sections.map((section, index) => ({
      id: index + 1,
      heading: section.heading,
      path: section.path,
    })),
  };
}

function UploadConversion({
  knowledgeBaseId,
  upload,
  source,
  onReplace,
}: {
  knowledgeBaseId: string;
  upload: KnowledgeUpload;
  source: string;
  onReplace: () => void;
}) {
  const token = useNeuxusToken();
  const queryClient = useQueryClient();
  const [mapping, setMapping] = useState<JsonMapping>(() =>
    createEmptyJsonMapping(),
  );
  const [savedMapping, setSavedMapping] = useState<RecordsEmbedMapping | null>(
    null,
  );
  const [mappingInitialized, setMappingInitialized] = useState(false);
  const statusKey = useMemo(
    () => UserQueryKey.RecordsEmbedStatus(knowledgeBaseId),
    [knowledgeBaseId],
  );
  const mappingKey = useMemo(
    () => UserQueryKey.RecordsMapping(knowledgeBaseId),
    [knowledgeBaseId],
  );

  const mappingQuery = useQuery({
    queryKey: mappingKey,
    queryFn: () => getRecordsMapping(token, knowledgeBaseId),
  });

  useEffect(() => {
    if (mappingInitialized || mappingQuery.isPending) return;
    const saved = mappingQuery.data?.mapping ?? null;
    setSavedMapping(saved);
    if (saved) setMapping(fromEmbedMapping(saved));
    setMappingInitialized(true);
  }, [mappingInitialized, mappingQuery.isPending, mappingQuery.data]);

  const statusQuery = useQuery({
    queryKey: statusKey,
    queryFn: () => getRecordsEmbedStatus(token, knowledgeBaseId),
  });

  useEffect(() => {
    const ac = new AbortController();
    let disposed = false;
    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = setTimeout(resolve, ms);
        ac.signal.addEventListener("abort", () => {
          clearTimeout(id);
          resolve();
        });
      });
    const accept = (next: RecordsEmbedJob | null) => {
      if (disposed) return;
      queryClient.setQueryData(statusKey, { job: next });
    };
    const run = async () => {
      while (!ac.signal.aborted) {
        try {
          await subscribeRecordsEmbedEvents(
            token,
            knowledgeBaseId,
            accept,
            ac.signal,
          );
        } catch {
          if (ac.signal.aborted) return;
        }
        if (ac.signal.aborted) return;
        try {
          const data = await getRecordsEmbedStatus(token, knowledgeBaseId);
          accept(data.job);
        } catch {
          /* reconnect loop retries */
        }
        await sleep(2000);
      }
    };
    void run();
    return () => {
      disposed = true;
      ac.abort();
    };
  }, [token, knowledgeBaseId, queryClient, statusKey]);

  const latestJob = statusQuery.data?.job ?? null;
  const job = latestJob?.uploadId === upload.id ? latestJob : null;
  const active = isActiveJob(job);

  const saveMappingMutation = useMutation({
    mutationFn: (nextMapping: RecordsEmbedMapping) =>
      saveRecordsMapping({
        apiKey: token,
        knowledgeBaseId,
        mapping: nextMapping,
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(mappingKey, data);
      setSavedMapping(data.mapping);
      setMapping(fromEmbedMapping(data.mapping));
    },
  });

  const embedMutation = useMutation({
    mutationFn: () =>
      startRecordsEmbed({
        apiKey: token,
        knowledgeBaseId,
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(statusKey, { job: data.job });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: statusKey });
      }
    },
  });

  const currentMapping = toEmbedMapping(mapping);
  const mappingDirty =
    savedMapping === null ||
    JSON.stringify(currentMapping) !== JSON.stringify(savedMapping);
  const busy = active || embedMutation.isPending;
  const savingMapping = saveMappingMutation.isPending;
  const percent = job ? jobPercent(job) : 0;
  const statusTitle = job
    ? job.status === "succeeded"
      ? "Embed complete"
      : job.status === "failed"
        ? "Embed failed"
        : job.status === "queued"
          ? "Queued"
          : (PHASE_LABEL[job.phase ?? ""] ?? "Processing")
    : null;

  return (
    <>
      <JsonConversionPanel
        idPrefix="kb-json-import"
        format={upload.format as JsonFormat}
        source={source}
        mapping={mapping}
        onMappingChange={setMapping}
        sourceReadOnly
        sourceDescription={
          <>
            <span className="font-medium text-foreground">
              {upload.filename}
            </span>{" "}
            · {upload.format.toUpperCase()} · {formatFileSize(upload.sizeBytes)}{" "}
            · Uploaded {formatDateTime(upload.createdAt)}
          </>
        }
        sourceActions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={onReplace}
            >
              Replace file
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/neuxus/learn/json-to-markdown">Conversion guide</Link>
            </Button>
          </>
        }
        mappingActions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={
              busy || savingMapping || !mappingDirty || mappingQuery.isLoading
            }
            onClick={() => saveMappingMutation.mutate(currentMapping)}
          >
            {savingMapping ? "Saving…" : "Save mapping"}
          </Button>
        }
        mappingFeedback={
          <>
            {mappingQuery.isError ? (
              <InlineError message={errorMessage(mappingQuery.error)} />
            ) : null}
            {saveMappingMutation.isError ? (
              <InlineError message={errorMessage(saveMappingMutation.error)} />
            ) : null}
            {!mappingDirty && savedMapping ? (
              <p
                role="status"
                className="m-0 flex items-center gap-2 text-ok text-sm"
              >
                <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                Mapping saved and validated.
              </p>
            ) : null}
            {mappingDirty && savedMapping ? (
              <p className="m-0 text-muted-foreground text-sm">
                Unsaved mapping changes. Save before embedding.
              </p>
            ) : null}
            {!savedMapping && !mappingQuery.isLoading ? (
              <p className="m-0 text-muted-foreground text-sm">
                Save the mapping to validate it against the uploaded source
                before embedding.
              </p>
            ) : null}
          </>
        }
      />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="text-lg">4. Embed records</CardTitle>
              <CardDescription>
                Convert the uploaded file with the saved mapping and create one
                embedding per record.
              </CardDescription>
            </div>
            <Button
              type="button"
              disabled={
                busy ||
                savingMapping ||
                mappingDirty ||
                !savedMapping ||
                mappingQuery.isLoading
              }
              onClick={() => embedMutation.mutate()}
            >
              {busy ? "Embedding…" : "Embed"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {embedMutation.isError ? (
            <InlineError message={errorMessage(embedMutation.error)} />
          ) : null}

          {job ? (
            <div
              role={job.status === "failed" ? "alert" : "status"}
              className="flex flex-col gap-2 rounded-xl border border-border bg-muted/20 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-sm">{statusTitle}</span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {job.processed}/{job.total}
                </span>
              </div>
              {job.status === "queued" || job.status === "processing" ? (
                <div
                  role="progressbar"
                  aria-label="Embed progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                  className="h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className="h-full rounded-full bg-link transition-all"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              ) : null}
              {job.status === "failed" && job.error ? (
                <p className="m-0 text-destructive text-sm leading-relaxed">
                  {job.error}
                </p>
              ) : null}
              {job.status === "succeeded" ? (
                <p className="m-0 text-muted-foreground text-sm">
                  {job.total} record{job.total === 1 ? "" : "s"} embedded
                  {job.finishedAt ? ` · ${formatDateTime(job.finishedAt)}` : ""}
                </p>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}

export function RecordImportSection({
  knowledgeBaseId,
}: {
  knowledgeBaseId: string;
}) {
  const token = useNeuxusToken();
  const [replacing, setReplacing] = useState(false);
  const latestQuery = useQuery({
    queryKey: UserQueryKey.LatestKnowledgeUpload(knowledgeBaseId),
    queryFn: () => getLatestKnowledgeUpload(token, knowledgeBaseId),
  });

  if (latestQuery.isLoading) {
    return (
      <Card>
        <CardContent>
          <LoadingState label="Checking for uploaded file…" />
        </CardContent>
      </Card>
    );
  }

  if (latestQuery.isError) {
    return (
      <Card>
        <CardContent>
          <ErrorState
            title="Unable to load uploaded file"
            message={errorMessage(latestQuery.error)}
            onRetry={() => void latestQuery.refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  const upload = latestQuery.data?.upload ?? null;
  const source = latestQuery.data?.source ?? null;

  if (!upload) {
    return <RecordUploadCard knowledgeBaseId={knowledgeBaseId} />;
  }

  if (replacing) {
    return (
      <RecordUploadCard
        knowledgeBaseId={knowledgeBaseId}
        onUploaded={() => setReplacing(false)}
        onCancel={() => setReplacing(false)}
      />
    );
  }

  return source !== null ? (
    <UploadConversion
      key={upload.id}
      knowledgeBaseId={knowledgeBaseId}
      upload={upload}
      source={source}
      onReplace={() => setReplacing(true)}
    />
  ) : (
    <Card>
      <CardContent>
        <ErrorState
          title="Uploaded file unavailable"
          message="The uploaded file metadata exists, but its source text could not be loaded."
        />
      </CardContent>
    </Card>
  );
}
