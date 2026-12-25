import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { ArrowRight, Database, Plus } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import {
  ApiError,
  createKnowledgeBase,
  type KnowledgeBase,
  listKnowledgeBases,
  UserQueryKey,
} from "@/neuxus/lib/api";
import { formatDateTime } from "@/shared/lib/date-time";
import {
  getKnowledgeBaseKindMeta,
  KnowledgeBaseKindBadge,
} from "./knowledge-base-kind";
import { useNeuxusToken } from "./neuxus-shell";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

const createSchema = z.object({
  kind: z.enum(["corpus-markdown", "records"]),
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

const CREATE_KIND_OPTIONS = [
  {
    value: "corpus-markdown",
    ...getKnowledgeBaseKindMeta("corpus-markdown"),
    description: "Ingest Markdown from a Git-backed corpus.",
  },
  {
    value: "records",
    ...getKnowledgeBaseKindMeta("records"),
    description: "Upload JSON or JSONL and render records to Markdown.",
  },
] as const;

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
    defaultValues: { kind: "corpus-markdown", id: "", name: "" },
  });
  const selectedKind = form.watch("kind");
  const createsRecords = selectedKind === "records";

  const createMutation = useMutation({
    mutationFn: (values: CreateValues) =>
      createKnowledgeBase({
        apiKey,
        kind: values.kind,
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
      id="create-kb-form"
      className="flex flex-col gap-4 rounded-xl border border-border bg-muted/20 p-4"
      onSubmit={form.handleSubmit((values) => createMutation.mutate(values))}
    >
      <h3 className="m-0 font-semibold text-base text-foreground tracking-tight">
        New knowledge base
      </h3>
      <div className="flex flex-col gap-2">
        <Label>Type</Label>
        <Controller
          control={form.control}
          name="kind"
          render={({ field }) => (
            <RadioGroup
              value={field.value}
              onValueChange={field.onChange}
              disabled={createMutation.isPending}
              className="grid gap-2 sm:grid-cols-2"
            >
              {CREATE_KIND_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = field.value === option.value;
                return (
                  <label
                    key={option.value}
                    htmlFor={`kb-create-kind-${option.value}`}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors focus-within:ring-2 focus-within:ring-ring motion-reduce:transition-none",
                      selected
                        ? "border-primary bg-primary/5"
                        : "border-border bg-background hover:bg-muted/40",
                      createMutation.isPending &&
                        "cursor-not-allowed opacity-60",
                    )}
                  >
                    <RadioGroupItem
                      id={`kb-create-kind-${option.value}`}
                      value={option.value}
                      className="mt-0.5"
                    />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex items-center gap-2 font-medium text-foreground text-sm">
                        <Icon
                          className="size-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        {option.label}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {option.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </RadioGroup>
          )}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="kb-create-id">Id</Label>
        <Input
          id="kb-create-id"
          placeholder={createsRecords ? "products" : "docs"}
          disabled={createMutation.isPending}
          aria-describedby={
            form.formState.errors.id ? "kb-create-id-error" : undefined
          }
          aria-invalid={!!form.formState.errors.id}
          {...form.register("id")}
        />
        {form.formState.errors.id ? (
          <span
            id="kb-create-id-error"
            className="text-destructive text-xs"
            role="alert"
          >
            {form.formState.errors.id.message}
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="kb-create-name">Name</Label>
        <Input
          id="kb-create-name"
          placeholder={createsRecords ? "Product catalog" : "Product docs"}
          disabled={createMutation.isPending}
          aria-describedby={
            form.formState.errors.name ? "kb-create-name-error" : undefined
          }
          aria-invalid={!!form.formState.errors.name}
          {...form.register("name")}
        />
        {form.formState.errors.name ? (
          <span
            id="kb-create-name-error"
            className="text-destructive text-xs"
            role="alert"
          >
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
          {createMutation.isPending ? "Creating..." : "Create knowledge base"}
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

export function KnowledgeBaseListPanel() {
  const token = useNeuxusToken();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  const basesQuery = useQuery({
    queryKey: UserQueryKey.KnowledgeBases,
    queryFn: () => listKnowledgeBases(token),
  });
  const bases = basesQuery.data ?? [];

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="text-2xl">Knowledge bases</CardTitle>
              <CardDescription>
                Select a knowledge base to manage its settings, content, and
                imports.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant={creating ? "secondary" : "default"}
              aria-controls="create-kb-form"
              aria-expanded={creating}
              onClick={() => setCreating((current) => !current)}
            >
              <Plus aria-hidden="true" />
              New knowledge base
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {creating ? (
            <CreateBaseForm
              apiKey={token}
              onCreated={(base) => {
                setCreating(false);
                navigate(
                  `/neuxus/knowledge-base/${encodeURIComponent(base.id)}`,
                );
              }}
              onCancel={() => setCreating(false)}
            />
          ) : null}

          {basesQuery.isLoading ? (
            <LoadingState label="Loading knowledge bases..." />
          ) : basesQuery.isError ? (
            <ErrorState
              title="Unable to load knowledge bases"
              message={errorMessage(basesQuery.error)}
              onRetry={() => void basesQuery.refetch()}
            />
          ) : bases.length === 0 ? (
            <EmptyState
              icon={Database}
              title="No knowledge bases yet"
              description="Create one to manage its settings, content, and imports."
            />
          ) : (
            <ul className="m-0 flex list-none flex-col overflow-hidden rounded-xl border border-border p-0">
              {bases.map((base) => {
                const meta = getKnowledgeBaseKindMeta(base.kind);
                const Icon = meta.icon;
                return (
                  <li
                    key={base.id}
                    className="border-border border-b last:border-b-0"
                  >
                    <Link
                      to={`/neuxus/knowledge-base/${encodeURIComponent(base.id)}`}
                      className="group flex flex-col gap-3 px-4 py-3.5 no-underline transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto_auto] sm:items-center sm:gap-4"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground transition-colors group-hover:text-foreground">
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-foreground group-hover:text-link">
                            {base.name}
                          </div>
                          <div className="break-all font-mono text-muted-foreground text-xs">
                            {base.id}
                          </div>
                        </div>
                      </div>

                      <div className="flex min-w-0 flex-col items-start gap-1">
                        <KnowledgeBaseKindBadge kind={base.kind} />
                        <span className="text-muted-foreground text-xs">
                          {meta.description}
                        </span>
                      </div>

                      <div className="flex flex-col gap-0.5 text-xs sm:text-right">
                        <span className="text-muted-foreground">Created</span>
                        <span className="font-mono text-muted-foreground">
                          {formatDateTime(base.createdAt)}
                        </span>
                      </div>

                      <ArrowRight
                        className="hidden size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none sm:block"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
