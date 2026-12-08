import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type SessionStatusChipProps = {
  apiUrl: string;
  sessionId: string | null;
  healthLoading: boolean;
  healthOk: boolean;
  healthError: string | null;
};

export function SessionStatusChip({
  apiUrl,
  sessionId,
  healthLoading,
  healthOk,
  healthError,
}: SessionStatusChipProps) {
  const [open, setOpen] = useState(false);

  const statusLabel = healthLoading
    ? "API health checking"
    : healthOk
      ? "API healthy"
      : "API down";

  const dotClass = healthLoading
    ? "bg-muted-foreground"
    : healthOk
      ? "bg-ok"
      : "bg-destructive";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`${statusLabel}. Open session details.`}
          title={statusLabel}
        >
          <span className={`block h-2.5 w-2.5 rounded-full ${dotClass}`} />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Session &amp; API</DialogTitle>
          <DialogDescription>
            Live connection details for this chat session.
          </DialogDescription>
        </DialogHeader>
        <dl className="m-0 flex flex-col gap-3 text-sm">
          <div>
            <dt className="m-0 text-muted-foreground text-xs">API health</dt>
            <dd
              className={
                healthLoading
                  ? "m-0 mt-0.5 text-muted-foreground"
                  : healthOk
                    ? "m-0 mt-0.5 text-ok"
                    : "m-0 mt-0.5 text-destructive"
              }
            >
              {healthLoading
                ? "Checking…"
                : healthOk
                  ? "ok"
                  : `down${healthError ? ` (${healthError})` : ""}`}
            </dd>
          </div>
          <div>
            <dt className="m-0 text-muted-foreground text-xs">API base URL</dt>
            <dd className="m-0 mt-0.5 break-all font-mono text-foreground text-xs">
              {apiUrl}
            </dd>
          </div>
          <div>
            <dt className="m-0 text-muted-foreground text-xs">
              Current session
            </dt>
            <dd className="m-0 mt-0.5 break-all font-mono text-foreground text-xs">
              {sessionId ?? "none — New chat or Ask"}
            </dd>
          </div>
        </dl>
      </DialogContent>
    </Dialog>
  );
}
