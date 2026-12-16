import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Database } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import {
  ApiError,
  createKnowledgeBase,
  deleteKnowledgeBase,
  type KnowledgeBase,
  listKnowledgeBases,
  UserQueryKey,
  updateKnowledgeBase,
} from "@/neuxus/lib/api";
import { CorpusSettingsBlock } from "./corpus-settings-block";
import { KnowledgeBaseSelector } from "./knowledge-base-selector";
import { KnowledgeGlossaryBlock } from "./knowledge-glossary-block";
import { KnowledgePagesBlock } from "./knowledge-pages-block";
import { useNeuxusToken } from "./neuxus-shell";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

const createSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(
      /^[a-z0-9][a-z0-9-]*$/,
      "lowercase letters, digits, and dashes only",
    ),
  name: z.string().trim().min(1, "name is required"),
});
type CreateValues = z.infer<typeof createSchema>;

const renameSchema = z.object({
  name: z.string().trim().min(1, "name is required"),
});
type RenameValues = z.infer<typeof renameSchema>;

/** Create form — corpus-backed only for now (`writable: false`). */
function CreateBaseForm({
  apiKey,
  onCreated,
  onCancel,
}: {
  apiKey: string;
  onCreated: (base: KnowledgeBase) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { id: "", name: "" },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateValues) =>
      createKnowledgeBase({
        apiKey,
        id: values.id.trim(),
        name: values.name.trim(),
      }),
    onSuccess: async (base) => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.KnowledgeBases,
      });
      onCreated(base);
    },
  });

  return (
    <form
      className="flex flex-col gap-4 rounded-lg border border-border bg-muted/20 p-4"
      onSubmit={form.handleSubmit((values) => createMutation.mutate(values))}
    >
      <h3 className="m-0 font-medium text-base text-foreground">
        New knowledge base
      </h3>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="kb-create-id">Id</Label>
        <Input
          id="kb-create-id"
          placeholder="docs"
          disabled={createMutation.isPending}
          aria-invalid={!!form.formState.errors.id}
          {...form.register("id")}
        />
        {form.formState.errors.id ? (
          <span className="text-destructive text-xs">
            {form.formState.errors.id.message}
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="kb-create-name">Name</Label>
        <Input
          id="kb-create-name"
          placeholder="Product docs"
          disabled={createMutation.isPending}
          aria-invalid={!!form.formState.errors.name}
          {...form.register("name")}
        />
        {form.formState.errors.name ? (
          <span className="text-destructive text-xs">
            {form.formState.errors.name.message}
          </span>
        ) : null}
      </div>
      {createMutation.isError ? (
        <p role="alert" className="m-0 text-destructive text-sm">
          {errorMessage(createMutation.error)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={createMutation.isPending}>
          {createMutation.isPending ? "Creating…" : "Create knowledge base"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={createMutation.isPending}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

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
      className="flex flex-col gap-4 rounded-lg border border-border bg-muted/20 p-4"
      onSubmit={form.handleSubmit((values) => renameMutation.mutate(values))}
    >
      <h3 className="m-0 font-medium text-base text-foreground">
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
          {renameMutation.isPending ? "Saving…" : "Save name"}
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
    <div className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
      <p className="m-0 text-foreground text-sm">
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
          {deleteMutation.isPending ? "Deleting…" : "Delete knowledge base"}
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

export function KnowledgeBasePanel() {
  const token = useNeuxusToken();
  const [kbId, setKbId] = useState<string | null>(null);
  const [panel, setPanel] = useState<"none" | "create" | "rename" | "delete">(
    "none",
  );

  const basesQuery = useQuery({
    queryKey: UserQueryKey.KnowledgeBases,
    queryFn: () => listKnowledgeBases(token),
  });
  const bases = basesQuery.data ?? [];
  const selected = bases.find((base) => base.id === kbId) ?? null;

  useEffect(() => {
    const data = basesQuery.data;
    if (!data) return;
    if (kbId && data.some((base) => base.id === kbId)) return;
    setKbId(data[0]?.id ?? null);
  }, [kbId, basesQuery.data]);

  const switchPanel = (next: "create" | "rename" | "delete") => {
    setPanel((current) => (current === next ? "none" : next));
  };

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Knowledge base</CardTitle>
          <CardDescription>
            Pick a knowledge base, then inspect ingested pages and manage its
            corpus.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <KnowledgeBaseSelector
              actorApiKey={token}
              selectedId={kbId}
              onSelect={(id) => {
                setKbId(id);
                setPanel("none");
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => switchPanel("create")}
            >
              New knowledge base
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!selected}
              onClick={() => switchPanel("rename")}
            >
              Rename
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!selected}
              onClick={() => switchPanel("delete")}
            >
              Delete
            </Button>
            {selected ? (
              <Button asChild variant="outline">
                <Link
                  to={`/neuxus/retrieval?kb=${encodeURIComponent(selected.id)}`}
                >
                  Test retrieval
                </Link>
              </Button>
            ) : null}
          </div>
          {panel === "create" ? (
            <CreateBaseForm
              apiKey={token}
              onCreated={(base) => {
                setKbId(base.id);
                setPanel("none");
              }}
              onCancel={() => setPanel("none")}
            />
          ) : null}
          {panel === "rename" && selected ? (
            <RenameBaseForm
              key={selected.id}
              apiKey={token}
              base={selected}
              onDone={() => setPanel("none")}
              onCancel={() => setPanel("none")}
            />
          ) : null}
          {panel === "delete" && selected ? (
            <DeleteBaseConfirm
              key={selected.id}
              apiKey={token}
              base={selected}
              onDeleted={() => {
                setKbId(null);
                setPanel("none");
              }}
              onCancel={() => setPanel("none")}
            />
          ) : null}
        </CardContent>
      </Card>

      {basesQuery.isLoading ? (
        <Card>
          <CardContent>
            <LoadingState label="Loading knowledge bases…" />
          </CardContent>
        </Card>
      ) : basesQuery.isError ? (
        <Card>
          <CardContent>
            <ErrorState
              title="Unable to load knowledge bases"
              message={errorMessage(basesQuery.error)}
              onRetry={() => void basesQuery.refetch()}
            />
          </CardContent>
        </Card>
      ) : !selected ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Database}
              title="No knowledge bases yet"
              description="Use New knowledge base above to create the first one."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          {selected.writable ? (
            <Card>
              <CardContent>
                <p className="m-0 text-muted-foreground text-sm">
                  This is a direct-write knowledge base with no corpus. Page
                  editing is not available yet.
                </p>
              </CardContent>
            </Card>
          ) : (
            <CorpusSettingsBlock
              actorApiKey={token}
              knowledgeBaseId={selected.id}
            />
          )}
          <KnowledgeGlossaryBlock
            actorApiKey={token}
            knowledgeBaseId={selected.id}
            writable={selected.writable}
          />
          <Suspense
            fallback={
              <Card>
                <CardContent>
                  <LoadingState label="Loading pages…" />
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
      )}
    </div>
  );
}
