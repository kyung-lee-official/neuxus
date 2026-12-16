import { zodResolver } from "@hookform/resolvers/zod";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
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
      return "border-destructive text-destructive";
    case "warn":
      return "border-amber-500 text-amber-600 dark:text-amber-400";
    default:
      return "";
  }
}

function LogRow({ row, onOpen }: { row: AdminLogItem; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="flex w-full cursor-pointer flex-wrap items-start gap-x-3 gap-y-1 border-border border-b px-3 py-2.5 text-left font-sans last:border-b-0 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
      onClick={onOpen}
    >
      <time className="shrink-0 font-mono text-muted-foreground text-xs">
        {formatTime(row.createdAt)}
      </time>
      <Badge
        variant="outline"
        className={`shrink-0 font-mono uppercase ${levelClass(row.level)}`}
      >
        {row.level}
      </Badge>
      {row.name ? (
        <span className="shrink-0 font-mono text-muted-foreground text-xs">
          {row.name}
        </span>
      ) : null}
      <span className="min-w-40 flex-1 break-words text-sm">{row.msg}</span>
      <span className="font-mono text-muted-foreground text-xs">#{row.id}</span>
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

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-lg">Logs</CardTitle>
              <CardDescription>
                Persisted application logs, newest first. Search also matches
                values in the metadata, including request IDs.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                void queryClient.invalidateQueries({
                  queryKey: ["log", "entries"],
                })
              }
              disabled={logs.isFetching}
            >
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            onSubmit={form.handleSubmit((values) => setFilters(values))}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="log-search">Search</Label>
              <Input
                id="log-search"
                placeholder="Message, logger, request ID…"
                {...form.register("q")}
              />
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
                    <SelectTrigger id="log-level">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All levels</SelectItem>
                      {["trace", "debug", "info", "warn", "error", "fatal"].map(
                        (level) => (
                          <SelectItem key={level} value={level}>
                            {level}
                          </SelectItem>
                        ),
                      )}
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
            <div className="flex flex-col gap-1.5">
              <Label>Date range</Label>
              <Controller
                control={form.control}
                name="range"
                render={({ field }) => (
                  <DateRangePicker
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={logs.isFetching}>
                Apply
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  form.reset(EMPTY_FILTERS);
                  setFilters(EMPTY_FILTERS);
                }}
              >
                Clear
              </Button>
            </div>
          </form>

          {logs.isPending ? (
            <p className="text-muted-foreground text-sm">Loading logs…</p>
          ) : logs.isError ? (
            <p role="alert" className="text-destructive text-sm">
              {logs.error instanceof ApiError || logs.error instanceof Error
                ? logs.error.message
                : "Could not load logs."}
            </p>
          ) : rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No log entries match these filters.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border">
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
              className="self-start"
              disabled={logs.isFetchingNextPage}
              onClick={() => void logs.fetchNextPage()}
            >
              {logs.isFetchingNextPage ? "Loading…" : "Load more"}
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
        <DialogContent className="flex h-[85dvh] max-h-dvh flex-col overflow-hidden sm:max-w-4xl">
          {selected ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className={`font-mono uppercase ${levelClass(selected.level)}`}
                  >
                    {selected.level}
                  </Badge>
                  Log #{selected.id}
                </DialogTitle>
                <DialogDescription>
                  {formatTime(selected.createdAt)}
                  {selected.name ? ` · ${selected.name}` : ""}
                  {selected.userId ? ` · user ${selected.userId}` : ""}
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end">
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
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
                <p className="m-0 whitespace-pre-wrap break-words text-sm">
                  {selected.msg}
                </p>
                <div className="flex min-h-48 flex-1 flex-col gap-1.5">
                  <h3 className="m-0 font-medium text-sm">Metadata</h3>
                  <pre className="m-0 min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 font-mono text-xs">
                    {JSON.stringify(selected.meta, null, 2)}
                  </pre>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
