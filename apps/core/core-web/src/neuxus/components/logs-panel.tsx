import { zodResolver } from "@hookform/resolvers/zod";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronRight,
  CircleAlert,
  Copy,
  FileText,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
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
import { DateRangePicker } from "@/components/ui/date-range-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  type AdminLogItem,
  ApiError,
  listLogs,
  UserQueryKey,
} from "@/neuxus/lib/api";
import { useNeuxusToken } from "./neuxus-shell";

const filterSchema = z.object({
  q: z.string().max(200),
  level: z.string(),
  name: z.string().max(100),
  range: z.custom<DateRange | undefined>(
    (value) =>
      value === undefined ||
      (typeof value === "object" &&
        value !== null &&
        ("from" in value
          ? value.from === undefined || value.from instanceof Date
          : true) &&
        ("to" in value
          ? value.to === undefined || value.to instanceof Date
          : true)),
  ),
});
type Filters = z.infer<typeof filterSchema>;

const EMPTY_FILTERS: Filters = {
  q: "",
  level: "",
  name: "",
  range: undefined,
};

const LEVELS = ["trace", "debug", "info", "warn", "error", "fatal"];

function startOfDay(date: Date): string {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).toISOString();
}

function endOfDay(date: Date): string {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999,
  ).toISOString();
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function levelClass(level: string): string {
  switch (level) {
    case "error":
    case "fatal":
      return "border-destructive/40 bg-destructive/10 text-destructive";
    case "warn":
      return "border-warning/40 bg-amber-50 text-amber-800 dark:bg-warning/10 dark:text-warning";
    case "debug":
    case "trace":
      return "border-border bg-muted/50 text-muted-foreground";
    default:
      return "border-border bg-background text-foreground";
  }
}

function LogRow({ row, onOpen }: { row: AdminLogItem; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="group flex w-full flex-wrap items-start gap-x-3 gap-y-1.5 border-border border-b px-4 py-3 text-left last:border-b-0 hover:bg-muted/40 focus-visible:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:grid md:grid-cols-12 md:items-start md:gap-3"
      onClick={onOpen}
    >
      <time
        className="order-1 shrink-0 font-mono text-muted-foreground text-xs md:order-none md:col-span-2 md:pt-0.5"
        dateTime={row.createdAt}
      >
        {formatTime(row.createdAt)}
      </time>
      <Badge
        variant="outline"
        className={`order-2 shrink-0 font-mono uppercase md:order-none md:col-span-2 ${levelClass(row.level)}`}
      >
        {row.level}
      </Badge>
      {row.name ? (
        <span className="order-3 min-w-0 truncate font-mono text-muted-foreground text-xs md:order-none md:col-span-2 md:pt-0.5">
          {row.name}
        </span>
      ) : (
        <span className="hidden font-mono text-muted-foreground text-xs md:col-span-2 md:block md:pt-0.5">
          —
        </span>
      )}
      <span className="order-4 ml-auto font-mono text-muted-foreground text-xs md:order-none md:col-span-1 md:ml-0 md:pt-0.5 md:text-right">
        #{row.id}
      </span>
      <span className="order-5 line-clamp-2 basis-full text-sm leading-relaxed md:order-none md:col-span-4 md:basis-auto">
        {row.msg}
      </span>
      <ChevronRight
        aria-hidden="true"
        className="hidden size-4 shrink-0 text-muted-foreground/60 group-hover:text-muted-foreground motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 md:order-none md:col-span-1 md:block md:justify-self-end"
      />
    </button>
  );
}

export function LogsPanel() {
  const token = useNeuxusToken();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [selected, setSelected] = useState<AdminLogItem | null>(null);
  const [copied, setCopied] = useState(false);
  const form = useForm<Filters>({
    resolver: zodResolver(filterSchema),
    defaultValues: EMPTY_FILTERS,
  });
  const searchValue = form.watch("q");

  const logs = useInfiniteQuery({
    queryKey: UserQueryKey.Logs(filters),
    queryFn: ({ pageParam }) =>
      listLogs(token, {
        q: filters.q,
        level: filters.level,
        name: filters.name,
        from: filters.range?.from ? startOfDay(filters.range.from) : undefined,
        to: filters.range?.to ? endOfDay(filters.range.to) : undefined,
        cursor: pageParam,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });

  const rows = useMemo(
    () => logs.data?.pages.flatMap((page) => page.items) ?? [],
    [logs.data],
  );
  const hasActiveFilters = Boolean(
    filters.q ||
      filters.level ||
      filters.name ||
      filters.range?.from ||
      filters.range?.to,
  );

  function refreshLogs() {
    void queryClient.invalidateQueries({ queryKey: ["log", "entries"] });
  }

  function clearFilters() {
    form.reset(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <CardTitle className="text-2xl">Logs</CardTitle>
              <CardDescription>
                Persisted application logs, newest first. Select an entry to
                inspect its message and metadata.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={refreshLogs}
              disabled={logs.isFetching}
            >
              <RefreshCw
                aria-hidden="true"
                className={logs.isFetching ? "motion-safe:animate-spin" : ""}
              />
              {logs.isFetching ? "Refreshing…" : "Refresh"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <form
            aria-label="Filter logs"
            className="grid gap-4 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-2 xl:grid-cols-4"
            onSubmit={form.handleSubmit((values) => setFilters(values))}
          >
            <div className="flex flex-col gap-1.5 xl:col-span-2">
              <Label htmlFor="log-search">Search</Label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="log-search"
                  className="pr-9 pl-9"
                  placeholder="Message, logger, request ID…"
                  {...form.register("q")}
                />
                {searchValue ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => {
                      form.setValue("q", "", { shouldDirty: true });
                      setFilters((current) => ({ ...current, q: "" }));
                    }}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="log-level">Level</Label>
              <Controller
                control={form.control}
                name="level"
                render={({ field }) => (
                  <Select
                    value={field.value || "all"}
                    onValueChange={(value) =>
                      field.onChange(value === "all" ? "" : value)
                    }
                  >
                    <SelectTrigger id="log-level" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All levels</SelectItem>
                      {LEVELS.map((level) => (
                        <SelectItem key={level} value={level}>
                          {level}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="log-name">Logger name</Label>
              <Input
                id="log-name"
                placeholder="e.g. retrieve"
                {...form.register("name")}
              />
            </div>
            <div className="flex flex-col gap-1.5 xl:col-span-2">
              <Label htmlFor="log-date-range">Date range</Label>
              <Controller
                control={form.control}
                name="range"
                render={({ field }) => (
                  <DateRangePicker
                    id="log-date-range"
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
            <div className="flex items-end justify-end gap-2 xl:col-span-2">
              <Button type="button" variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
              <Button type="submit" disabled={logs.isFetching}>
                Apply filters
              </Button>
            </div>
          </form>

          <div className="flex items-baseline justify-between gap-3">
            <h2 className="m-0 font-medium text-sm">Entries</h2>
            {!logs.isPending && !logs.isError ? (
              <span className="text-muted-foreground text-xs">
                {rows.length} {rows.length === 1 ? "entry" : "entries"} loaded
                {logs.hasNextPage ? " · more available" : ""}
              </span>
            ) : null}
          </div>

          {logs.isPending ? (
            <div className="space-y-2" role="status">
              <span className="sr-only">Loading logs…</span>
              {Array.from({ length: 5 }).map((_, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed loading placeholders
                <Skeleton key={index} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : logs.isError ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4"
            >
              <div className="flex items-start gap-2.5">
                <CircleAlert
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-destructive"
                />
                <div className="space-y-1">
                  <p className="m-0 font-medium text-sm">Unable to load logs</p>
                  <p className="m-0 text-muted-foreground text-sm">
                    {logs.error instanceof ApiError ||
                    logs.error instanceof Error
                      ? logs.error.message
                      : "The server did not return a readable response."}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                onClick={refreshLogs}
                disabled={logs.isFetching}
              >
                Try again
              </Button>
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-border border-dashed px-4 py-12 text-center">
              <div className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                <FileText className="size-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="m-0 font-medium text-sm">
                  {hasActiveFilters
                    ? "No logs match these filters"
                    : "No logs yet"}
                </h3>
                <p className="m-0 max-w-sm text-muted-foreground text-sm">
                  {hasActiveFilters
                    ? "Try a wider date range, a different level, or clear the filters to see all entries."
                    : "New application logs will appear here as the server writes them."}
                </p>
              </div>
              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border bg-background">
              <div className="hidden border-border border-b bg-muted/30 px-4 py-2 text-muted-foreground text-xs md:grid md:grid-cols-12 md:gap-3">
                <span className="md:col-span-2">Time</span>
                <span className="md:col-span-2">Level</span>
                <span className="md:col-span-2">Logger</span>
                <span className="md:col-span-4">Message</span>
                <span className="text-right md:col-span-1">ID</span>
                <span className="sr-only md:col-span-1">Open</span>
              </div>
              {rows.map((row) => (
                <LogRow
                  key={row.id}
                  row={row}
                  onOpen={() => setSelected(row)}
                />
              ))}
            </div>
          )}

          {logs.hasNextPage ? (
            <Button
              type="button"
              variant="outline"
              className="self-center"
              disabled={logs.isFetchingNextPage}
              onClick={() => void logs.fetchNextPage()}
            >
              {logs.isFetchingNextPage ? "Loading…" : "Load more entries"}
            </Button>
          ) : null}
        </CardContent>
      </Card>
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null);
            setCopied(false);
          }
        }}
      >
        <DialogContent className="flex h-[85dvh] max-h-dvh flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
          {selected ? (
            <>
              <DialogHeader className="border-border border-b px-6 py-5 pr-12">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle>Log #{selected.id}</DialogTitle>
                  <Badge
                    variant="outline"
                    className={`font-mono uppercase ${levelClass(selected.level)}`}
                  >
                    {selected.level}
                  </Badge>
                </div>
                <DialogDescription className="flex flex-wrap gap-x-3 gap-y-1">
                  <span>{formatTime(selected.createdAt)}</span>
                  {selected.name ? <span>Logger: {selected.name}</span> : null}
                  {selected.userId ? (
                    <span>User: {selected.userId}</span>
                  ) : null}
                </DialogDescription>
              </DialogHeader>
              <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-6">
                <section className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="m-0 font-semibold text-sm">Message</h3>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            JSON.stringify(selected, null, 2),
                          );
                          setCopied(true);
                        } catch {
                          setCopied(false);
                        }
                      }}
                    >
                      {copied ? <Check /> : <Copy />}
                      {copied ? "Copied" : "Copy log"}
                    </Button>
                  </div>
                  <p className="m-0 whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/30 p-3 text-sm leading-relaxed">
                    {selected.msg}
                  </p>
                </section>
                <section className="flex min-h-48 flex-1 flex-col gap-2">
                  <h3 className="m-0 font-semibold text-sm">Metadata</h3>
                  <pre className="m-0 min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs leading-relaxed">
                    {JSON.stringify(selected.meta, null, 2)}
                  </pre>
                </section>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
