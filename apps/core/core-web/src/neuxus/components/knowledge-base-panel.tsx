import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import {
  ApiError,
  deleteKnowledgeBase,
  type KnowledgeBase,
  listKnowledgeBases,
  UserQueryKey,
  updateKnowledgeBase,
} from "@/neuxus/lib/api";
import { CorpusSettingsBlock } from "./corpus-settings-block";
import {
  getKnowledgeBaseKindMeta,
  KnowledgeBaseKindBadge,
} from "./knowledge-base-kind";
import { KnowledgeGlossaryBlock } from "./knowledge-glossary-block";
import { KnowledgePagesBlock } from "./knowledge-pages-block";
import { useNeuxusToken } from "./neuxus-shell";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

const renameSchema = z.object({
  name: z.string().trim().min(1, "name is required"),
});
type RenameValues = z.infer<typeof renameSchema>;

/** Rename form for the selected base. */
function RenameBaseForm({
  apiKey,
  base,
  onDone,
  onCancel,
}: {
  apiKey: string;
  base: KnowledgeBase;
  onDone: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<RenameValues>({
    resolver: zodResolver(renameSchema),
    defaultValues: { name: base.name },
  });

  const renameMutation = useMutation({
    mutationFn: (values: RenameValues) =>
      updateKnowledgeBase({
        apiKey,
        id: base.id,
        name: values.name.trim(),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.KnowledgeBases,
      });
      onDone();
    },
  });

  return (
    <form
      className="flex flex-col gap-4 rounded-xl border border-border bg-muted/20 p-4"
      onSubmit={form.handleSubmit((values) => renameMutation.mutate(values))}
    >
      <h3 className="m-0 font-semibold text-base text-foreground tracking-tight">
        Rename {base.id}
      </h3>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="kb-rename-name">Name</Label>
        <Input
          id="kb-rename-name"
          disabled={renameMutation.isPending}
          aria-invalid={!!form.formState.errors.name}
          {...form.register("name")}
        />
        {form.formState.errors.name ? (
          <span className="text-destructive text-xs">
            {form.formState.errors.name.message}
          </span>
        ) : null}
      </div>
      {renameMutation.isError ? (
        <p role="alert" className="m-0 text-destructive text-sm">
          {errorMessage(renameMutation.error)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={renameMutation.isPending}>
          {renameMutation.isPending ? "Saving..." : "Save name"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={renameMutation.isPending}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Delete confirm for the selected base (cascades to its pages/chunks). */
function DeleteBaseConfirm({
  apiKey,
  base,
  onDeleted,
  onCancel,
}: {
  apiKey: string;
  base: KnowledgeBase;
  onDeleted: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const deleteMutation = useMutation({
    mutationFn: () => deleteKnowledgeBase({ apiKey, id: base.id }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.KnowledgeBases,
      });
      onDeleted();
    },
  });

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
      <p className="m-0 text-foreground text-sm leading-relaxed">
        Delete <span className="font-mono">{base.id}</span>? This removes its
        pages, chunks, and vectors.
      </p>
      {deleteMutation.isError ? (
        <p role="alert" className="m-0 text-destructive text-sm">
          {errorMessage(deleteMutation.error)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="destructive"
          disabled={deleteMutation.isPending}
          onClick={() => deleteMutation.mutate()}
        >
          {deleteMutation.isPending ? "Deleting..." : "Delete knowledge base"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={deleteMutation.isPending}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function KnowledgeBasePanel({
  knowledgeBaseId,
}: {
  knowledgeBaseId: string;
}) {
  const token = useNeuxusToken();
  const navigate = useNavigate();
  const [panel, setPanel] = useState<"none" | "rename" | "delete">("none");

  const basesQuery = useQuery({
    queryKey: UserQueryKey.KnowledgeBases,
    queryFn: () => listKnowledgeBases(token),
  });
  const bases = basesQuery.data ?? [];
  const selected = bases.find((base) => base.id === knowledgeBaseId) ?? null;

  const switchPanel = (next: "rename" | "delete") => {
    setPanel((current) => (current === next ? "none" : next));
  };

  return (
    <div className="flex w-full flex-col gap-4">
      <Button asChild variant="ghost" size="sm" className="-ml-2 self-start">
        <Link to="/neuxus/knowledge-base">
          <ArrowLeft aria-hidden="true" />
          Knowledge bases
        </Link>
      </Button>

      {basesQuery.isLoading ? (
        <Card>
          <CardContent>
            <LoadingState label="Loading knowledge base..." />
          </CardContent>
        </Card>
      ) : basesQuery.isError ? (
        <Card>
          <CardContent>
            <ErrorState
              title="Unable to load knowledge base"
              message={errorMessage(basesQuery.error)}
              onRetry={() => void basesQuery.refetch()}
            />
          </CardContent>
        </Card>
      ) : !selected ? (
        <Card>
          <CardContent>
            <ErrorState
              title="Knowledge base not found"
              message={`No knowledge base exists with the id "${knowledgeBaseId}".`}
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="break-words text-2xl">
                      {selected.name}
                    </CardTitle>
                    <KnowledgeBaseKindBadge kind={selected.kind} />
                  </div>
                  <CardDescription className="break-all font-mono text-xs">
                    {selected.id}
                  </CardDescription>
                  <p className="m-0 text-muted-foreground text-sm">
                    {getKnowledgeBaseKindMeta(selected.kind).description}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selected.kind === "records" ? (
                    <Button asChild>
                      <Link
                        to={`/neuxus/knowledge-base/${encodeURIComponent(selected.id)}/upload`}
                      >
                        Upload file
                      </Link>
                    </Button>
                  ) : null}
                  <Button asChild variant="outline">
                    <Link
                      to={`/neuxus/retrieval?kb=${encodeURIComponent(selected.id)}`}
                    >
                      Test retrieval
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => switchPanel("rename")}
                  >
                    Rename
                  </Button>
                  <Button
                    type="button"
                    variant="outline-destructive"
                    onClick={() => switchPanel("delete")}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </CardHeader>
            {panel !== "none" ? (
              <CardContent>
                {panel === "rename" ? (
                  <RenameBaseForm
                    key={selected.id}
                    apiKey={token}
                    base={selected}
                    onDone={() => setPanel("none")}
                    onCancel={() => setPanel("none")}
                  />
                ) : (
                  <DeleteBaseConfirm
                    key={selected.id}
                    apiKey={token}
                    base={selected}
                    onDeleted={() => navigate("/neuxus/knowledge-base")}
                    onCancel={() => setPanel("none")}
                  />
                )}
              </CardContent>
            ) : null}
          </Card>

          {selected.kind === "corpus-markdown" ? (
            <>
              <CorpusSettingsBlock
                actorApiKey={token}
                knowledgeBaseId={selected.id}
              />
              <KnowledgeGlossaryBlock
                actorApiKey={token}
                knowledgeBaseId={selected.id}
                writable={selected.writable}
              />
              <Suspense
                fallback={
                  <Card>
                    <CardContent>
                      <LoadingState label="Loading pages..." />
                    </CardContent>
                  </Card>
                }
              >
                <KnowledgePagesBlock
                  actorApiKey={token}
                  knowledgeBaseId={selected.id}
                />
              </Suspense>
            </>
          ) : (
            <Card>
              <CardContent>
                <EmptyState
                  icon={getKnowledgeBaseKindMeta(selected.kind).icon}
                  title={
                    selected.kind === "records"
                      ? "Upload JSON records"
                      : "No setup panel yet"
                  }
                  description={
                    selected.kind === "manual" || selected.writable
                      ? "This is a direct-write knowledge base with no corpus. Page editing is not available yet."
                      : selected.kind === "records"
                        ? "Upload one JSON or JSONL file to store it for import. Use the conversion guide to prepare your file."
                        : `This knowledge base uses the "${
                            getKnowledgeBaseKindMeta(selected.kind).label
                          }" pipeline. Its setup panel is not available yet.`
                  }
                  action={
                    selected.kind === "records" ? (
                      <div className="flex flex-wrap justify-center gap-2">
                        <Button asChild size="sm">
                          <Link
                            to={`/neuxus/knowledge-base/${encodeURIComponent(selected.id)}/upload`}
                          >
                            Upload JSON or JSONL
                          </Link>
                        </Button>
                        <Button asChild size="sm" variant="outline">
                          <Link to="/neuxus/learn/json-to-markdown">
                            Open JSON conversion guide
                          </Link>
                        </Button>
                      </div>
                    ) : undefined
                  }
                />
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
