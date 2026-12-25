import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  type EmbedTestResult,
  testChat,
  testEmbed,
  testImage,
} from "@/neuxus/lib/api";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

/** Wraps to its own full-width line inside the model row's tester area. */
const RESULT_CLASS =
  "m-0 basis-full rounded-lg border px-3 py-2 text-xs leading-relaxed";

type TesterProps = {
  apiKey: string;
  providerId: string;
  modelId: string;
  disabled?: boolean;
};

export function EmbeddingTester({
  apiKey,
  providerId,
  modelId,
  disabled = false,
}: TesterProps) {
  const mutation = useMutation({
    mutationFn: () => testEmbed({ apiKey, providerId, modelId }),
  });
  const result: EmbedTestResult | null = mutation.data ?? null;
  const preview = result ? result.embedding.slice(0, 8) : [];

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? "Testing…" : "Test embed"}
      </Button>
      {mutation.isError ? (
        <p
          role="alert"
          className={`${RESULT_CLASS} border-destructive/30 bg-destructive/5 text-destructive`}
        >
          {errorMessage(mutation.error)}
        </p>
      ) : null}
      {result && !mutation.isPending ? (
        <p
          role="status"
          className={`${RESULT_CLASS} border-border bg-muted/30 text-muted-foreground`}
        >
          dim {result.dim} ·{" "}
          <span className="break-all font-mono text-foreground">
            [{preview.map((n) => n.toFixed(4)).join(", ")}
            {result.embedding.length > preview.length ? ", …" : ""}]
          </span>
        </p>
      ) : null}
    </>
  );
}

export function TextChatTester({
  apiKey,
  providerId,
  modelId,
  disabled = false,
}: TesterProps) {
  const mutation = useMutation({
    mutationFn: () => testChat({ apiKey, providerId, modelId }),
  });

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? "Testing…" : "Test chat"}
      </Button>
      {mutation.isError ? (
        <p
          role="alert"
          className={`${RESULT_CLASS} border-destructive/30 bg-destructive/5 text-destructive`}
        >
          {errorMessage(mutation.error)}
        </p>
      ) : null}
      {mutation.data && !mutation.isPending ? (
        <p
          role="status"
          className={`${RESULT_CLASS} whitespace-pre-wrap border-border bg-muted/30 text-foreground`}
        >
          {mutation.data.response}
        </p>
      ) : null}
    </>
  );
}

export function ImageChatTester({
  apiKey,
  providerId,
  modelId,
  disabled = false,
}: TesterProps) {
  const mutation = useMutation({
    mutationFn: () => testImage({ apiKey, providerId, modelId }),
  });

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? "Testing…" : "Test image"}
      </Button>
      {mutation.isError ? (
        <p
          role="alert"
          className={`${RESULT_CLASS} border-destructive/30 bg-destructive/5 text-destructive`}
        >
          {errorMessage(mutation.error)}
        </p>
      ) : null}
      {mutation.data && !mutation.isPending ? (
        <p
          role="status"
          className={`${RESULT_CLASS} whitespace-pre-wrap border-border bg-muted/30 text-foreground`}
        >
          {mutation.data.response}
        </p>
      ) : null}
    </>
  );
}
