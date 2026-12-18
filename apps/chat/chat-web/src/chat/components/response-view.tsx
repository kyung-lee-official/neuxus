import type { AskMode } from "@/chat/lib/api";
import { modeLabel } from "@/chat/lib/query-modes";
import { LoadingState } from "@/components/ui/state-panel";
import { MarkdownBubble } from "./markdown-bubble";

export type ApiPayload = {
  userId?: string;
  sessionId?: string;
  mode?: AskMode;
  answer?: string;
  slug?: string;
  saved?: boolean;
  error?: string;
};

export function ResponseView({
  pending,
  payload,
}: {
  pending: boolean;
  payload: ApiPayload | null;
}) {
  if (pending) {
    return (
      <section className="flex flex-col gap-2.5">
        <h2 className="m-0 font-medium text-foreground text-lg">Response</h2>
        <LoadingState label="Calling API…" />
      </section>
    );
  }

  if (!payload) {
    return (
      <section className="flex flex-col gap-2.5">
        <h2 className="m-0 font-medium text-foreground text-lg">Response</h2>
        <p className="m-0 text-muted-foreground text-sm">
          Send an ask to see the response.
        </p>
      </section>
    );
  }

  const raw = JSON.stringify(payload, null, 2);

  return (
    <section className="flex flex-col gap-3.5">
      <h2 className="m-0 font-medium text-foreground text-lg">Response</h2>

      <div className="flex flex-col gap-3">
        {payload.error ? (
          <p
            role="alert"
            className="m-0 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive text-sm"
          >
            {payload.error}
          </p>
        ) : payload.saved ? (
          <div className="font-display text-base text-foreground leading-snug">
            <p className="m-0">
              Saved note{payload.slug ? ` as ` : "."}
              {payload.slug ? (
                <code className="font-mono text-sm">{payload.slug}</code>
              ) : null}
              {payload.userId ? ` for ${payload.userId}` : null}.
            </p>
          </div>
        ) : typeof payload.answer === "string" ? (
          <MarkdownBubble source={payload.answer} />
        ) : (
          <p className="m-0 text-muted-foreground text-sm">No answer field.</p>
        )}
      </div>

      {(payload.userId || payload.mode || payload.sessionId) &&
      !payload.error ? (
        <p className="m-0 font-mono text-muted-foreground text-xs">
          {[
            payload.userId ? `user ${payload.userId}` : null,
            payload.mode ? `mode ${modeLabel(payload.mode)}` : null,
            payload.sessionId ? `session ${payload.sessionId}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}

      <details className="rounded-lg border border-border bg-muted/20 p-3">
        <summary className="cursor-pointer rounded-sm font-medium text-foreground text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Raw JSON
        </summary>
        <pre className="m-0 mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed">
          {raw}
        </pre>
      </details>
    </section>
  );
}
