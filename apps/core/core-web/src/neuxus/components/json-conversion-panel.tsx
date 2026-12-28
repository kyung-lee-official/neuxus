import { CircleAlert, Eye, FileText, Plus, X } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CodeBlock,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockLine,
} from "@/components/ui/code-block";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";
import { JsonCodeEditor } from "@/shared/components/json-code-editor";
import { MarkdownPreview } from "@/shared/components/markdown-preview";

export type JsonFormat = "json" | "jsonl";

export type ContentSection = {
  id: number;
  heading: string;
  path: string;
};

export type JsonMapping = {
  recordPath: string;
  idPath: string;
  titlePath: string;
  tagsPath: string;
  localePath: string;
  sections: ContentSection[];
};

export type GeneratedPage = {
  id: string;
  title: string;
  markdown: string;
};

export type PreviewResult = {
  pages: GeneratedPage[];
  error: string | null;
};

export function createEmptyJsonMapping(): JsonMapping {
  return {
    recordPath: "",
    idPath: "",
    titlePath: "",
    tagsPath: "",
    localePath: "",
    sections: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readPath(value: unknown, rawPath: string): unknown {
  const trimmed = rawPath.trim();
  if (trimmed === "" || trimmed === "$") return value;

  const path = trimmed.replace(/^\$\.?/, "");
  const tokens = path
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .map((token) => token.trim())
    .filter(Boolean);

  let current: unknown = value;
  for (const token of tokens) {
    if (Array.isArray(current) && /^\d+$/.test(token)) {
      current = current[Number(token)];
    } else if (isRecord(current)) {
      current = current[token];
    } else {
      return undefined;
    }
  }
  return current;
}

function stringifyScalar(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return "";
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function humanizeKey(key: string): string {
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (spaced === "") return key;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function indentLines(text: string, prefix: string): string {
  return text
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}

function renderObjectBullets(value: Record<string, unknown>): string {
  const lines: string[] = [];
  for (const [key, entry] of Object.entries(value)) {
    if (entry === null || entry === undefined || entry === "") continue;
    const label = humanizeKey(key);

    if (isRecord(entry)) {
      const nested = renderObjectBullets(entry);
      if (nested) lines.push(`- **${label}:**\n${indentLines(nested, "  ")}`);
      continue;
    }

    if (Array.isArray(entry)) {
      if (entry.length === 0) continue;
      const allScalars = entry.every(
        (item) => !isRecord(item) && !Array.isArray(item),
      );
      if (allScalars) {
        const text = entry.map(stringifyScalar).filter(Boolean).join(", ");
        if (text) lines.push(`- **${label}:** ${text}`);
      } else {
        const nested = renderValueMarkdown(entry);
        if (nested) lines.push(`- **${label}:**\n${indentLines(nested, "  ")}`);
      }
      continue;
    }

    const scalar = stringifyScalar(entry);
    if (scalar) lines.push(`- **${label}:** ${scalar}`);
  }
  return lines.join("\n");
}

function renderValueMarkdown(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "";
    return value
      .map((item, index) => {
        if (isRecord(item)) {
          const nested = renderObjectBullets(item);
          return nested
            ? `- **Item ${index + 1}:**\n${indentLines(nested, "  ")}`
            : "";
        }
        if (Array.isArray(item)) {
          const nested = renderValueMarkdown(item);
          return nested ? `- ${nested.replace(/\n/g, "\n  ")}` : "";
        }
        const scalar = stringifyScalar(item);
        return scalar ? `- ${scalar}` : "";
      })
      .filter(Boolean)
      .join("\n");
  }
  if (isRecord(value)) return renderObjectBullets(value);
  return "";
}

function rootKey(rawPath: string): string | null {
  const trimmed = rawPath.trim().replace(/^\$\.?/, "");
  if (trimmed === "") return null;
  return trimmed.split(/[.[]/)[0]?.trim() || null;
}

function renderGenericFields(record: unknown, mapping: JsonMapping): string {
  if (!isRecord(record)) return renderValueMarkdown(record);

  const mappedRootKeys = new Set(
    [mapping.idPath, mapping.titlePath, mapping.tagsPath, mapping.localePath]
      .map(rootKey)
      .filter((key): key is string => key !== null),
  );

  return Object.entries(record)
    .filter(([key]) => !mappedRootKeys.has(key))
    .map(([key, value]) => {
      const rendered = renderValueMarkdown(value);
      if (!rendered) return "";
      return `## ${humanizeKey(key)}\n\n${rendered}`;
    })
    .filter(Boolean)
    .join("\n\n");
}

function normalizeTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(stringifyScalar).filter(Boolean);
  }
  const scalar = stringifyScalar(value);
  return scalar ? [scalar] : [];
}

function generatePageMarkdown(
  record: unknown,
  index: number,
  mapping: JsonMapping,
): GeneratedPage {
  const idValue = stringifyScalar(readPath(record, mapping.idPath));
  const titleValue = stringifyScalar(readPath(record, mapping.titlePath));
  const tags = normalizeTags(readPath(record, mapping.tagsPath));
  const locale = stringifyScalar(readPath(record, mapping.localePath));

  const id = idValue || `record-${index + 1}`;
  const title = titleValue || idValue || `Record ${index + 1}`;

  const lines: string[] = [`# ${oneLine(title)}`];

  const metadata: string[] = [];
  if (idValue) metadata.push(`ID: ${oneLine(idValue)}`);
  if (tags.length > 0) metadata.push(`Tags: ${tags.join(", ")}`);
  if (locale) metadata.push(`Locale: ${oneLine(locale)}`);
  if (metadata.length > 0) lines.push("", metadata.join("\n"));

  if (mapping.sections.length === 0) {
    const rendered = renderGenericFields(record, mapping);
    if (rendered) lines.push("", rendered);
  } else {
    for (const section of mapping.sections) {
      const path = section.path.trim();
      if (path === "") continue;
      const rendered = renderValueMarkdown(readPath(record, path));
      if (!rendered) continue;
      const heading = section.heading.trim() || humanizeKey(path);
      lines.push("", `## ${oneLine(heading)}`, "", rendered);
    }
  }

  return {
    id,
    title: oneLine(title),
    markdown: `${lines.join("\n").trim()}\n`,
  };
}

function parseRecords(
  format: JsonFormat,
  source: string,
): { records: unknown[]; error: string | null } {
  if (source.trim() === "") {
    return { records: [], error: null };
  }

  try {
    if (format === "jsonl") {
      const records: unknown[] = [];
      const lines = source.replace(/\r\n/g, "\n").split("\n");
      for (const [index, line] of lines.entries()) {
        if (line.trim() === "") continue;
        try {
          records.push(JSON.parse(line) as unknown);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          return {
            records: [],
            error: `Line ${index + 1}: ${message}`,
          };
        }
      }
      return { records, error: null };
    }

    const parsed = JSON.parse(source) as unknown;
    return { records: [parsed], error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { records: [], error: message };
  }
}

export function buildJsonPreview(
  format: JsonFormat,
  source: string,
  mapping: JsonMapping,
): PreviewResult {
  const parsed = parseRecords(format, source);
  if (parsed.error) return { pages: [], error: parsed.error };

  let records: unknown[];
  if (format === "jsonl") {
    records = parsed.records;
  } else {
    if (parsed.records.length === 0) {
      records = [];
    } else {
      const root = parsed.records[0];
      const selected = readPath(root, mapping.recordPath);
      if (Array.isArray(selected)) {
        records = selected;
      } else if (selected === undefined || selected === null) {
        records = [];
      } else {
        records = [selected];
      }
    }
  }

  if (records.length === 0) {
    const selector = mapping.recordPath.trim();
    return {
      pages: [],
      error:
        format === "json" && selector
          ? `No records found at "${selector}".`
          : null,
    };
  }

  const pages = records.map((record, index) =>
    generatePageMarkdown(record, index, mapping),
  );
  return { pages, error: null };
}

function FieldLabel({
  htmlFor,
  children,
}: {
  htmlFor: string;
  children: ReactNode;
}) {
  return <Label htmlFor={htmlFor}>{children}</Label>;
}

export function JsonConversionPanel({
  idPrefix,
  format,
  source,
  mapping,
  onMappingChange,
  onSourceChange,
  onFormatChange,
  sourceDescription = "Paste any valid JSON document or JSON Lines file. No fixed record schema is required.",
  sourceReadOnly = false,
  sourceActions,
  mappingActions,
  mappingFeedback,
}: {
  idPrefix: string;
  format: JsonFormat;
  source: string;
  mapping: JsonMapping;
  onMappingChange: (mapping: JsonMapping) => void;
  onSourceChange?: (source: string) => void;
  onFormatChange?: (format: JsonFormat) => void;
  sourceDescription?: ReactNode;
  sourceReadOnly?: boolean;
  sourceActions?: ReactNode;
  mappingActions?: ReactNode;
  mappingFeedback?: ReactNode;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: source/format change resets selected preview record
  useEffect(() => {
    setSelectedIndex(0);
  }, [format, source]);

  const preview = useMemo(
    () => buildJsonPreview(format, source, mapping),
    [format, source, mapping],
  );
  const safeIndex = Math.min(
    selectedIndex,
    Math.max(preview.pages.length - 1, 0),
  );
  const selectedPage = preview.pages[safeIndex];
  const highlightedMarkdown = useHighlightedCode(
    selectedPage?.markdown ?? "",
    "markdown",
  );
  let codeLineKey = 0;
  const highlightedLines = highlightedMarkdown.map((line) => ({
    key: `code-line-${codeLineKey++}`,
    content: line,
  }));

  function updateSection(id: number, patch: Partial<ContentSection>) {
    onMappingChange({
      ...mapping,
      sections: mapping.sections.map((section) =>
        section.id === id ? { ...section, ...patch } : section,
      ),
    });
  }

  function removeSection(id: number) {
    onMappingChange({
      ...mapping,
      sections: mapping.sections.filter((section) => section.id !== id),
    });
  }

  function addSection() {
    const nextId =
      mapping.sections.reduce((max, section) => Math.max(max, section.id), 0) +
      1;
    onMappingChange({
      ...mapping,
      sections: [...mapping.sections, { id: nextId, heading: "", path: "" }],
    });
  }

  const recordPathId = `${idPrefix}-record-path`;
  const idPathId = `${idPrefix}-id-path`;
  const titlePathId = `${idPrefix}-title-path`;
  const tagsPathId = `${idPrefix}-tags-path`;
  const localePathId = `${idPrefix}-locale-path`;

  return (
    <>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <CardTitle className="text-lg">1. Source data</CardTitle>
                <CardDescription className="break-words">
                  {sourceDescription}
                </CardDescription>
              </div>
              {sourceActions ? (
                <div className="flex flex-wrap items-center gap-2">
                  {sourceActions}
                </div>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground text-sm">Format</span>
              {onFormatChange ? (
                <fieldset className="m-0 inline-flex items-center gap-1 rounded-lg border border-border bg-muted/30 p-1">
                  <legend className="sr-only">Source format</legend>
                  {(["json", "jsonl"] as const).map((option) => (
                    <Button
                      key={option}
                      type="button"
                      size="sm"
                      aria-pressed={format === option}
                      variant={format === option ? "secondary" : "ghost"}
                      onClick={() => onFormatChange(option)}
                    >
                      {option === "json" ? "JSON" : "JSONL"}
                    </Button>
                  ))}
                </fieldset>
              ) : (
                <Badge variant="outline" className="font-mono">
                  {format === "jsonl" ? "JSONL" : "JSON"}
                </Badge>
              )}
              <span className="ml-auto text-muted-foreground text-xs">
                {format === "jsonl"
                  ? "JSONL: one JSON value per line"
                  : "JSON document"}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>JSON / JSONL</Label>
              <JsonCodeEditor
                value={source}
                onChange={onSourceChange ?? (() => {})}
                readOnly={sourceReadOnly || !onSourceChange}
                ariaLabel="JSON or JSONL source"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <CardTitle className="text-lg">2. Field mapping</CardTitle>
                <CardDescription>
                  Pick fields with simple dot paths. Leave content sections
                  empty to render the entire record automatically.
                </CardDescription>
              </div>
              {mappingActions ? (
                <div className="flex flex-wrap items-center gap-2">
                  {mappingActions}
                </div>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor={recordPathId}>Record path</FieldLabel>
                <Input
                  id={recordPathId}
                  className="font-mono"
                  placeholder="empty = root document"
                  disabled={format === "jsonl"}
                  value={mapping.recordPath}
                  onChange={(event) =>
                    onMappingChange({
                      ...mapping,
                      recordPath: event.target.value,
                    })
                  }
                />
                <span className="text-muted-foreground text-xs">
                  {format === "jsonl"
                    ? "Each non-empty line is a record."
                    : "Path to an array or object, e.g. products"}
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor={idPathId}>ID path</FieldLabel>
                <Input
                  id={idPathId}
                  className="font-mono"
                  placeholder="sku"
                  value={mapping.idPath}
                  onChange={(event) =>
                    onMappingChange({ ...mapping, idPath: event.target.value })
                  }
                />
                <span className="text-muted-foreground text-xs">
                  Stable page identity within the knowledge base.
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor={titlePathId}>Title path</FieldLabel>
                <Input
                  id={titlePathId}
                  className="font-mono"
                  placeholder="name"
                  value={mapping.titlePath}
                  onChange={(event) =>
                    onMappingChange({
                      ...mapping,
                      titlePath: event.target.value,
                    })
                  }
                />
                <span className="text-muted-foreground text-xs">
                  Rendered as the Markdown H1 heading.
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor={tagsPathId}>Tags path</FieldLabel>
                <Input
                  id={tagsPathId}
                  className="font-mono"
                  placeholder="category"
                  value={mapping.tagsPath}
                  onChange={(event) =>
                    onMappingChange({
                      ...mapping,
                      tagsPath: event.target.value,
                    })
                  }
                />
                <span className="text-muted-foreground text-xs">
                  Array or single value, rendered as metadata.
                </span>
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <FieldLabel htmlFor={localePathId}>Locale path</FieldLabel>
                <Input
                  id={localePathId}
                  className="font-mono"
                  placeholder="optional, e.g. locale"
                  value={mapping.localePath}
                  onChange={(event) =>
                    onMappingChange({
                      ...mapping,
                      localePath: event.target.value,
                    })
                  }
                />
              </div>
            </div>

            <Separator />

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="m-0 font-medium text-foreground text-sm">
                    Content sections
                  </h3>
                  <p className="m-0 text-muted-foreground text-xs">
                    Turn selected fields into Markdown H2 sections.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addSection}
                >
                  <Plus aria-hidden="true" />
                  Add section
                </Button>
              </div>

              {mapping.sections.length === 0 ? (
                <div className="rounded-xl border border-border border-dashed bg-muted/10 px-3 py-3 text-muted-foreground text-xs leading-relaxed">
                  No sections mapped. The whole record will be recursively
                  flattened into readable key/value Markdown sections.
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {mapping.sections.map((section) => (
                    <div
                      key={section.id}
                      className="grid gap-2 rounded-xl border border-border bg-muted/20 p-2 sm:grid-cols-[1fr_1fr_auto]"
                    >
                      <Input
                        aria-label="Section heading"
                        className="font-mono"
                        placeholder="Heading"
                        value={section.heading}
                        onChange={(event) =>
                          updateSection(section.id, {
                            heading: event.target.value,
                          })
                        }
                      />
                      <Input
                        aria-label="Section field path"
                        className="font-mono"
                        placeholder="description or specs"
                        value={section.path}
                        onChange={(event) =>
                          updateSection(section.id, {
                            path: event.target.value,
                          })
                        }
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Remove section"
                        onClick={() => removeSection(section.id)}
                      >
                        <X aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {mappingFeedback ? (
              <div className="flex flex-col gap-2">{mappingFeedback}</div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="text-lg">3. Generated Markdown</CardTitle>
              <CardDescription>
                The rendered text is what would be embedded and returned as
                retrieval evidence.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                {preview.pages.length} record
                {preview.pages.length === 1 ? "" : "s"}
              </Badge>
              {selectedPage ? (
                <Badge variant="outline" className="font-mono">
                  {selectedPage.id}
                </Badge>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {preview.error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/5 p-3.5 text-sm"
            >
              <CircleAlert
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-destructive"
              />
              <div>
                <p className="m-0 font-medium text-foreground">
                  Could not generate preview
                </p>
                <p className="m-0 break-words text-muted-foreground leading-relaxed">
                  {preview.error}
                </p>
              </div>
            </div>
          ) : null}

          {!preview.error && preview.pages.length > 0 ? (
            <>
              {preview.pages.length > 1 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground text-xs">
                    Preview:
                  </span>
                  {preview.pages.map((page, index) => (
                    <Button
                      key={`${page.id}-${page.title}`}
                      type="button"
                      size="sm"
                      aria-pressed={index === safeIndex}
                      variant={index === safeIndex ? "secondary" : "outline"}
                      onClick={() => setSelectedIndex(index)}
                    >
                      {page.title}
                    </Button>
                  ))}
                </div>
              ) : null}

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex h-7 items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-muted-foreground text-xs">
                      <FileText className="size-3.5" aria-hidden="true" />
                      Markdown source
                    </div>
                    <CodeBlockCopyButton value={selectedPage?.markdown ?? ""} />
                  </div>
                  <CodeBlock className="h-128">
                    <CodeBlockContent className="min-h-0 flex-1">
                      {highlightedLines.map(({ key, content }) => (
                        <CodeBlockLine key={key}>{content}</CodeBlockLine>
                      ))}
                    </CodeBlockContent>
                  </CodeBlock>
                </div>

                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex h-7 items-center gap-2 text-muted-foreground text-xs">
                    <Eye className="size-3.5" aria-hidden="true" />
                    Rendered preview
                  </div>
                  <div className="h-128 overflow-auto rounded-lg border border-border bg-muted/20 p-4">
                    {selectedPage ? (
                      <MarkdownPreview markdown={selectedPage.markdown} />
                    ) : null}
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {!preview.error && preview.pages.length === 0 ? (
            <div className="rounded-xl border border-border border-dashed bg-muted/10 px-4 py-8 text-center">
              <p className="m-0 font-medium text-foreground text-sm">
                No records to preview yet
              </p>
              <p className="m-0 mt-1 text-muted-foreground text-sm">
                Paste JSON or JSONL above, or choose a sample dataset.
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
