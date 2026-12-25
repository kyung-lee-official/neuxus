import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { EmptyState, ErrorState } from "@/components/ui/state-panel";
import { Textarea } from "@/components/ui/textarea";
import {
  ApiError,
  type RetrieveImageResult,
  type RetrieveParentResult,
  retrieveEvidence,
} from "@/neuxus/lib/api";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

function scoreText(score: number): string {
  return score.toFixed(4);
}

function ParentCard({ parent }: { parent: RetrieveParentResult }) {
  return (
    <article className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="m-0 font-medium text-foreground text-sm">
          {parent.title || parent.pageId}
        </h4>
        <Badge variant="outline" className="font-mono">
          score {scoreText(parent.score)}
        </Badge>
      </div>
      <p className="m-0 break-all font-mono text-muted-foreground text-xs">
        {parent.knowledgeBaseId} · {parent.pageId} · {parent.parentId}
      </p>
      <pre className="m-0 whitespace-pre-wrap break-words font-sans text-foreground text-sm leading-relaxed">
        {parent.text}
      </pre>
    </article>
  );
}

function ImageCard({ image }: { image: RetrieveImageResult }) {
  return (
    <article className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="m-0 font-medium text-foreground text-sm">
          {image.title || image.pageId}
        </h4>
        <Badge variant="outline" className="font-mono">
          score {scoreText(image.score)}
        </Badge>
      </div>
      <p className="m-0 break-all font-mono text-muted-foreground text-xs">
        {image.knowledgeBaseId} · {image.pageId} · {image.imagePath}
      </p>
      <p className="m-0 text-foreground text-sm leading-relaxed">
        {image.description}
      </p>
    </article>
  );
}

const retrievalForm = z.object({
  question: z.string().trim().min(1),
  locale: z
    .string()
    .trim()
    .refine((value) => {
      if (!value) return true;
      try {
        Intl.getCanonicalLocales(value);
        return true;
      } catch {
        return false;
      }
    }, "Enter a valid locale tag, such as zh-CN."),
  includeChildren: z.boolean(),
});

/** Evidence-only retrieval test for one or more knowledge bases. */
export function RetrievalTesterBlock({
  actorApiKey,
  knowledgeBaseIds,
}: {
  actorApiKey: string;
  knowledgeBaseIds: string[];
}) {
  const form = useForm<z.infer<typeof retrievalForm>>({
    resolver: zodResolver(retrievalForm),
    defaultValues: { question: "", locale: "", includeChildren: false },
  });

  const mutation = useMutation({
    mutationFn: ({
      question,
      locale,
      includeChildren,
    }: z.infer<typeof retrievalForm>) =>
      retrieveEvidence({
        apiKey: actorApiKey,
        knowledgeBaseIds,
        question,
        locale: locale || undefined,
        includeChildren,
      }),
  });

  const result = mutation.data ?? null;
  const hits = result?.outcome.kind === "hits" ? result.outcome : null;
  const busy = mutation.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Test retrieval</CardTitle>
        <CardDescription>
          Runs the same retrieval as Ask against{" "}
          <span className="font-mono">{knowledgeBaseIds.join(", ")}</span>:
          embed the question, search child vectors, expand and cap parents, then
          search image descriptions. No model call.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form
          className="flex flex-col gap-3"
          onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="retrieval-question">Question</Label>
            <Textarea
              id="retrieval-question"
              className="min-h-20 resize-y"
              {...form.register("question")}
              disabled={busy}
              placeholder="Which profiles support layer height 0.2 mm?"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="retrieval-locale">Retrieval locale</Label>
            <Input
              id="retrieval-locale"
              placeholder="Use KB default"
              disabled={busy}
              aria-invalid={!!form.formState.errors.locale}
              aria-describedby="retrieval-locale-help"
              {...form.register("locale")}
            />
            <p
              id="retrieval-locale-help"
              className="text-muted-foreground text-xs"
            >
              {form.formState.errors.locale?.message ??
                "Enter a locale such as zh-CN, or leave blank to use each knowledge base’s default."}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Controller
              control={form.control}
              name="includeChildren"
              render={({ field }) => (
                <Checkbox
                  id="retrieval-include-children"
                  checked={field.value}
                  disabled={busy}
                  onCheckedChange={(checked) =>
                    field.onChange(checked === true)
                  }
                />
              )}
            />
            <Label
              htmlFor="retrieval-include-children"
              className="font-normal text-sm"
            >
              Include raw child hits
            </Label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              disabled={busy || form.watch("question").trim() === ""}
            >
              {busy ? "Retrieving…" : "Run retrieval"}
            </Button>
            {result && !busy ? (
              <span className="text-muted-foreground text-xs">
                {result.latencyMs} ms · {result.embeddingModel}
              </span>
            ) : null}
          </div>
        </form>

        {mutation.isError ? (
          <ErrorState
            title="Retrieval failed"
            message={errorMessage(mutation.error)}
          />
        ) : null}

        {result ? (
          <div className="flex flex-col gap-4">
            <Separator />
            {result.warnings && result.warnings.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {result.warnings.map((warning) => (
                  <li
                    key={`${warning.code}:${warning.knowledgeBaseId}`}
                    className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive text-xs leading-relaxed"
                  >
                    <span className="font-mono">{warning.knowledgeBaseId}</span>{" "}
                    · {warning.message}
                  </li>
                ))}
              </ul>
            ) : null}

            {result.outcome.kind === "no_hits" ? (
              <EmptyState
                icon={Search}
                title="No evidence found"
                description="The question embedded successfully, but neither parent chunks nor image descriptions matched."
                className="py-8"
              />
            ) : (
              <>
                <p className="m-0 rounded-xl border border-border bg-muted/30 px-3.5 py-3 font-mono text-muted-foreground text-xs leading-relaxed">
                  {hits?.signals.hits ?? 0} child hits ·{" "}
                  {hits?.signals.usedParents ?? 0} parents ·{" "}
                  {hits?.images.length ?? 0} images · top{" "}
                  {hits?.signals.topScore == null
                    ? "—"
                    : scoreText(hits.signals.topScore)}{" "}
                  · margin{" "}
                  {hits?.signals.margin == null
                    ? "—"
                    : scoreText(hits.signals.margin)}
                  {hits?.signals.truncated ? " · truncated" : ""}
                </p>

                <div className="flex flex-col gap-2.5">
                  <h3 className="m-0 font-semibold text-base text-foreground tracking-tight">
                    Parents ({hits?.parents.length ?? 0})
                  </h3>
                  {hits && hits.parents.length > 0 ? (
                    hits.parents.map((parent) => (
                      <ParentCard
                        key={`${parent.knowledgeBaseId}:${parent.parentId}`}
                        parent={parent}
                      />
                    ))
                  ) : (
                    <p className="m-0 text-muted-foreground text-sm">
                      No parent hits.
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2.5">
                  <h3 className="m-0 font-semibold text-base text-foreground tracking-tight">
                    Images ({hits?.images.length ?? 0})
                  </h3>
                  {hits && hits.images.length > 0 ? (
                    hits.images.map((image) => (
                      <ImageCard
                        key={`${image.knowledgeBaseId}:${image.pageId}:${image.imagePath}`}
                        image={image}
                      />
                    ))
                  ) : (
                    <p className="m-0 text-muted-foreground text-sm">
                      No image hits.
                    </p>
                  )}
                </div>

                {hits?.children && hits.children.length > 0 ? (
                  <details className="rounded-xl border border-border bg-background p-3.5">
                    <summary className="cursor-pointer rounded-sm font-medium text-foreground text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      Raw child hits ({hits.children.length})
                    </summary>
                    <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
                      {hits.children.map((child) => (
                        <li
                          key={`${child.knowledgeBaseId}:${child.childId}`}
                          className="border-border border-t pt-2 first:border-t-0 first:pt-0"
                        >
                          <p className="m-0 font-mono text-muted-foreground text-xs">
                            {child.knowledgeBaseId} · {child.childId} ·{" "}
                            {child.pageId} · score {scoreText(child.score)}
                          </p>
                          <pre className="m-0 mt-1 whitespace-pre-wrap break-words font-sans text-foreground text-sm leading-snug">
                            {child.text}
                          </pre>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </>
            )}

            <details className="rounded-xl border border-border bg-background p-3.5">
              <summary className="cursor-pointer rounded-sm font-medium text-foreground text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Raw JSON
              </summary>
              <pre className="m-0 mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-snug">
                {JSON.stringify(result, null, 2)}
              </pre>
            </details>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
