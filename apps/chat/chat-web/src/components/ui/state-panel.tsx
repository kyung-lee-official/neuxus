import { cn } from "cn";
import { CircleAlert, LoaderCircle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function LoadingState({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <p
      role="status"
      className={cn(
        "m-0 flex items-center gap-2 text-muted-foreground text-sm",
        className,
      )}
    >
      <LoaderCircle
        aria-hidden="true"
        className="size-4 shrink-0 motion-safe:animate-spin"
      />
      {label}
    </p>
  );
}

export function ErrorState({
  title = "Unable to load",
  message,
  onRetry,
  retryLabel = "Try again",
  className,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4",
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <CircleAlert
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-destructive"
        />
        <div className="space-y-1">
          <p className="m-0 font-medium text-sm">{title}</p>
          <p className="m-0 text-muted-foreground text-sm">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={onRetry}
        >
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-border border-dashed px-4 py-10 text-center",
        className,
      )}
    >
      <div className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <h3 className="m-0 font-medium text-sm">{title}</h3>
        <p className="m-0 max-w-sm text-muted-foreground text-sm">
          {description}
        </p>
      </div>
      {action}
    </div>
  );
}
