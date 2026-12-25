import { Braces, Check, Copy, Eye, FileText, RotateCcw, X } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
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
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

type Format = "json" | "jsonl";

type ContentSection = {
  id: number;
  heading: string;
  path: string;
};

type Mapping = {
  recordPath: string;
  idPath: string;
  titlePath: string;
  tagsPath: string;
  localePath: string;
  sections: ContentSection[];
};

type DemoPreset = {
  id: string;
  label: string;
  format: Format;
  source: string;
  mapping: Mapping;
};

type GeneratedPage = {
  id: string;
  title: string;
  markdown: string;
};

type PreviewResult = {
  pages: GeneratedPage[];
  error: string | null;
};

const PRODUCT_PRESET: DemoPreset = {
  id: "products",
  label: "Product catalog (JSON)",
  format: "json",
  source: `{
  "exportedAt": "2026-12-25",
  "products": [
    {
      "sku": "X1",
      "name": "CHITUBOX X1",
      "category": "Resin printer",
      "description": "A compact 8K resin 3D printer for everyday prototyping and dental models.",
      "specs": {
        "buildVolume": "218 x 123 x 235 mm",
        "layerHeight": "0.01-0.2 mm",
        "lightSource": "COB UV"
      },
      "compatibility": ["CHITUBOX Pro", "CHITUBOX Basic"]
    },
    {
      "sku": "X2",
      "name": "CHITUBOX X2",
      "category": "Resin printer",
      "description": "A larger 12K resin 3D printer for batch production and detailed parts.",
      "specs": {
        "buildVolume": "300 x 170 x 300 mm",
        "layerHeight": "0.01-0.2 mm",
        "lightSource": "COB UV"
      },
      "compatibility": ["CHITUBOX Pro"]
    }
  ]
}`,
  mapping: {
    recordPath: "products",
    idPath: "sku",
    titlePath: "name",
    tagsPath: "category",
    localePath: "",
    sections: [
      { id: 1, heading: "Description", path: "description" },
      { id: 2, heading: "Specifications", path: "specs" },
      { id: 3, heading: "Compatibility", path: "compatibility" },
    ],
  },
};

const FAQ_PRESET: DemoPreset = {
  id: "faq",
  label: "Support FAQ (JSONL)",
  format: "jsonl",
  source: `{"id":"faq-1","question":"How do I calibrate resin exposure?","answer":"Run an exposure test print and choose the setting with the sharpest details and strongest supports.","tags":["resin","calibration"]}
{"id":"faq-2","question":"Why is my print peeling from the build plate?","answer":"Increase bottom exposure time, level the build plate, and check that the bottom layer count is high enough.","tags":["troubleshooting","adhesion"]}`,
  mapping: {
    recordPath: "",
    idPath: "id",
    titlePath: "question",
    tagsPath: "tags",
    localePath: "",
    sections: [{ id: 1, heading: "Answer", path: "answer" }],
  },
};

const ORDERS_PRESET: DemoPreset = {
  id: "orders",
  label: "Nested order (JSON fallback)",
  format: "json",
  source: `{
  "orderId": "SO-2048",
  "customer": {
    "name": "Acme Dental",
    "country": "KR",
    "address": {
      "city": "Seoul",
      "postalCode": "04524"
    }
  },
  "shipping": {
    "method": "Express",
    "eta": "2 business days"
  },
  "items": [
    { "sku": "RES-GRAY", "quantity": 3 },
    { "sku": "FILM-A4", "quantity": 10 }
  ],
  "notes": "Deliver before Friday."
}`,
  mapping: {
    recordPath: "",
    idPath: "orderId",
    titlePath: "orderId",
    tagsPath: "",
    localePath: "",
    sections: [],
  },
};

const PRESETS = [PRODUCT_PRESET, FAQ_PRESET, ORDERS_PRESET] as const;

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

function renderGenericFields(record: unknown, mapping: Mapping): string {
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
  mapping: Mapping,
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
  format: Format,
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

function buildPreview(
  format: Format,
  source: string,
  mapping: Mapping,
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

function renderInline(text: string): ReactNode[] {
  const parts = text
    .split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g)
    .filter((part) => part !== "");
  let inlineKey = 0;

  return parts.map((part) => {
    const key = `inline-${inlineKey++}`;
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={key} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={key}
          className="rounded bg-muted px-1 py-0.5 font-mono text-xs"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    return <span key={key}>{part}</span>;
  });
}

function keyedTextItems(items: string[]): Array<{ key: string; text: string }> {
  const seen = new Map<string, number>();
  return items.map((text) => {
    const count = seen.get(text) ?? 0;
    seen.set(text, count + 1);
    return { key: `${text}-${count}`, text };
  });
}

function isBlockStart(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed === "---" ||
    trimmed.startsWith("```") ||
    /^#{1,4}\s+/.test(trimmed) ||
    /^[-*]\s+/.test(trimmed) ||
    /^\d+\.\s+/.test(trimmed)
  );
}

type ListItemNode = {
  key: string;
  text: string;
  children: ListItemNode[];
};

function parseListNodes(
  rawLines: string[],
  startKey: number,
): { nodes: ListItemNode[]; nextKey: number } {
  const root: ListItemNode[] = [];
  const stack: Array<{ indent: number; children: ListItemNode[] }> = [
    { indent: -1, children: root },
  ];
  let nextKey = startKey;

  for (const rawLine of rawLines) {
    const match = rawLine.match(/^(\s*)(?:[-*]|\d+\.)\s+(.*)$/);
    if (!match) continue;
    const indent = (match[1] ?? "").replace(/\t/g, "  ").length;
    const node: ListItemNode = {
      key: `li-${nextKey++}`,
      text: match[2] ?? "",
      children: [],
    };

    while (
      stack.length > 1 &&
      indent <= (stack[stack.length - 1]?.indent ?? -1)
    ) {
      stack.pop();
    }
    const parent = stack[stack.length - 1];
    if (!parent) continue;
    parent.children.push(node);
    stack.push({ indent, children: node.children });
  }

  return { nodes: root, nextKey };
}

function renderListNodes(
  nodes: ListItemNode[],
  ordered: boolean,
  rootKey?: string,
): ReactNode {
  const className = ordered
    ? "my-2 flex list-decimal flex-col gap-1 pl-5 text-sm leading-relaxed"
    : "my-2 flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed";
  const items = nodes.map((node) => (
    <li key={node.key} className="pl-1">
      {renderInline(node.text)}
      {node.children.length > 0 ? renderListNodes(node.children, false) : null}
    </li>
  ));

  return ordered ? (
    <ol key={rootKey} className={className}>
      {items}
    </ol>
  ) : (
    <ul key={rootKey} className={className}>
      {items}
    </ul>
  );
}

function MarkdownPreview({ markdown }: { markdown: string }) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const nodes: ReactNode[] = [];
  let index = 0;
  let key = 0;

  while (index < lines.length) {
    const rawLine = lines[index] ?? "";
    const line = rawLine.trim();

    if (line === "") {
      index += 1;
      continue;
    }

    if (line === "---") {
      nodes.push(<Separator key={`md-${key++}`} className="my-5" />);
      index += 1;
      continue;
    }

    if (line.startsWith("```")) {
      index += 1;
      const codeLines: string[] = [];
      while (index < lines.length) {
        const current = lines[index] ?? "";
        if (current.trim().startsWith("```")) {
          index += 1;
          break;
        }
        codeLines.push(current);
        index += 1;
      }
      nodes.push(
        <pre
          key={`md-${key++}`}
          className="m-0 overflow-x-auto rounded-lg border border-border bg-background p-3 font-mono text-xs leading-relaxed"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 1;
      const text = headingMatch[2] ?? "";
      const className =
        level === 1
          ? "mt-0 mb-3 font-heading font-semibold text-2xl text-foreground"
          : level === 2
            ? "mt-5 mb-2 font-heading font-medium text-lg text-foreground first:mt-0"
            : level === 3
              ? "mt-4 mb-1.5 font-medium text-base text-foreground"
              : "mt-3 mb-1 font-medium text-sm text-foreground";

      if (level === 1) {
        nodes.push(
          <h1 key={`md-${key++}`} className={className}>
            {renderInline(text)}
          </h1>,
        );
      } else if (level === 2) {
        nodes.push(
          <h2 key={`md-${key++}`} className={className}>
            {renderInline(text)}
          </h2>,
        );
      } else if (level === 3) {
        nodes.push(
          <h3 key={`md-${key++}`} className={className}>
            {renderInline(text)}
          </h3>,
        );
      } else {
        nodes.push(
          <h4 key={`md-${key++}`} className={className}>
            {renderInline(text)}
          </h4>,
        );
      }
      index += 1;
      continue;
    }

    if (/^\s*(?:[-*]|\d+\.)\s+/.test(rawLine)) {
      const ordered = /^\s*\d+\.\s+/.test(rawLine);
      const listLines: string[] = [];
      while (index < lines.length) {
        const itemLine = lines[index] ?? "";
        if (itemLine.trim() === "") break;
        if (!/^\s*(?:[-*]|\d+\.)\s+/.test(itemLine)) break;
        listLines.push(itemLine);
        index += 1;
      }
      const parsedList = parseListNodes(listLines, key);
      key = parsedList.nextKey;
      nodes.push(renderListNodes(parsedList.nodes, ordered, `md-${key++}`));
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length) {
      const current = lines[index] ?? "";
      if (current.trim() === "" || isBlockStart(current)) break;
      paragraph.push(current.trim());
      index += 1;
    }
    if (paragraph.length === 0) {
      paragraph.push(line);
      index += 1;
    }
    nodes.push(
      <p
        key={`md-${key++}`}
        className="my-2 text-foreground text-sm leading-relaxed"
      >
        {keyedTextItems(paragraph).map(({ key: partKey, text }, partIndex) => (
          <span key={partKey}>
            {partIndex > 0 ? " " : ""}
            {renderInline(text)}
          </span>
        ))}
      </p>,
    );
  }

  return <div className="flex flex-col">{nodes}</div>;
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

export function JsonImportDemo() {
  const [format, setFormat] = useState<Format>(PRODUCT_PRESET.format);
  const [source, setSource] = useState(PRODUCT_PRESET.source);
  const [recordPath, setRecordPath] = useState(
    PRODUCT_PRESET.mapping.recordPath,
  );
  const [idPath, setIdPath] = useState(PRODUCT_PRESET.mapping.idPath);
  const [titlePath, setTitlePath] = useState(PRODUCT_PRESET.mapping.titlePath);
  const [tagsPath, setTagsPath] = useState(PRODUCT_PRESET.mapping.tagsPath);
  const [localePath, setLocalePath] = useState(
    PRODUCT_PRESET.mapping.localePath,
  );
  const [sections, setSections] = useState<ContentSection[]>(
    PRODUCT_PRESET.mapping.sections,
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  const mapping: Mapping = useMemo(
    () => ({
      recordPath,
      idPath,
      titlePath,
      tagsPath,
      localePath,
      sections,
    }),
    [recordPath, idPath, titlePath, tagsPath, localePath, sections],
  );

  const preview = useMemo(
    () => buildPreview(format, source, mapping),
    [format, source, mapping],
  );

  const safeIndex = Math.min(
    selectedIndex,
    Math.max(preview.pages.length - 1, 0),
  );
  const selectedPage = preview.pages[safeIndex];

  function applyPreset(preset: DemoPreset) {
    setFormat(preset.format);
    setSource(preset.source);
    setRecordPath(preset.mapping.recordPath);
    setIdPath(preset.mapping.idPath);
    setTitlePath(preset.mapping.titlePath);
    setTagsPath(preset.mapping.tagsPath);
    setLocalePath(preset.mapping.localePath);
    setSections(preset.mapping.sections);
    setSelectedIndex(0);
    setCopied(false);
  }

  async function copyMarkdown() {
    if (!selectedPage) return;
    try {
      await navigator.clipboard.writeText(selectedPage.markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be unavailable in an insecure context.
    }
  }

  function updateSection(id: number, patch: Partial<ContentSection>) {
    setSections((current) =>
      current.map((section) =>
        section.id === id ? { ...section, ...patch } : section,
      ),
    );
  }

  function removeSection(id: number) {
    setSections((current) => current.filter((section) => section.id !== id));
  }

  function addSection() {
    setSections((current) => {
      const nextId =
        current.reduce((max, section) => Math.max(max, section.id), 0) + 1;
      return [...current, { id: nextId, heading: "", path: "" }];
    });
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="text-2xl">JSON import demo</CardTitle>
              <CardDescription>
                Preview how arbitrary JSON and JSONL records become light
                Markdown for the{" "}
                <code className="font-mono text-xs">records</code> pipeline.
                This page runs entirely in your browser and sends nothing to the
                backend.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="gap-1.5">
              <Braces className="size-3" aria-hidden="true" />
              Frontend only
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground text-sm">Try a sample:</span>
          {PRESETS.map((preset) => (
            <Button
              key={preset.id}
              type="button"
              variant={
                source === preset.source && format === preset.format
                  ? "secondary"
                  : "outline"
              }
              size="sm"
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </Button>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => applyPreset(PRODUCT_PRESET)}
          >
            <RotateCcw aria-hidden="true" />
            Reset
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">1. Source data</CardTitle>
            <CardDescription>
              Paste any valid JSON document or JSON Lines file. No fixed record
              schema is required.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground text-sm">Format</span>
              <div className="inline-flex rounded-lg border border-border bg-muted/30 p-1">
                {(["json", "jsonl"] as const).map((option) => (
                  <Button
                    key={option}
                    type="button"
                    size="xs"
                    variant={format === option ? "secondary" : "ghost"}
                    onClick={() => setFormat(option)}
                  >
                    {option === "json" ? "JSON" : "JSONL"}
                  </Button>
                ))}
              </div>
              <span className="ml-auto text-muted-foreground text-xs">
                JSONL: one JSON value per line
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="json-demo-source">JSON / JSONL</FieldLabel>
              <Textarea
                id="json-demo-source"
                className="min-h-80 resize-y font-mono text-xs leading-relaxed"
                spellCheck={false}
                aria-invalid={preview.error ? true : undefined}
                value={source}
                onChange={(event) => setSource(event.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">2. Field mapping</CardTitle>
            <CardDescription>
              Pick fields with simple dot paths. Leave content sections empty to
              render the entire record automatically.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="json-demo-record-path">
                  Record path
                </FieldLabel>
                <Input
                  id="json-demo-record-path"
                  className="font-mono"
                  placeholder="empty = root document"
                  disabled={format === "jsonl"}
                  value={recordPath}
                  onChange={(event) => setRecordPath(event.target.value)}
                />
                <span className="text-muted-foreground text-xs">
                  {format === "jsonl"
                    ? "Each non-empty line is a record."
                    : "Path to an array or object, e.g. products"}
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="json-demo-id-path">ID path</FieldLabel>
                <Input
                  id="json-demo-id-path"
                  className="font-mono"
                  placeholder="sku"
                  value={idPath}
                  onChange={(event) => setIdPath(event.target.value)}
                />
                <span className="text-muted-foreground text-xs">
                  Stable page identity within the knowledge base.
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="json-demo-title-path">
                  Title path
                </FieldLabel>
                <Input
                  id="json-demo-title-path"
                  className="font-mono"
                  placeholder="name"
                  value={titlePath}
                  onChange={(event) => setTitlePath(event.target.value)}
                />
                <span className="text-muted-foreground text-xs">
                  Rendered as the Markdown H1 heading.
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="json-demo-tags-path">Tags path</FieldLabel>
                <Input
                  id="json-demo-tags-path"
                  className="font-mono"
                  placeholder="category"
                  value={tagsPath}
                  onChange={(event) => setTagsPath(event.target.value)}
                />
                <span className="text-muted-foreground text-xs">
                  Array or single value, rendered as metadata.
                </span>
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <FieldLabel htmlFor="json-demo-locale-path">
                  Locale path
                </FieldLabel>
                <Input
                  id="json-demo-locale-path"
                  className="font-mono"
                  placeholder="optional, e.g. locale"
                  value={localePath}
                  onChange={(event) => setLocalePath(event.target.value)}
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
                  + Add section
                </Button>
              </div>

              {sections.length === 0 ? (
                <div className="rounded-lg border border-border border-dashed bg-muted/20 px-3 py-3 text-muted-foreground text-xs">
                  No sections mapped. The whole record will be recursively
                  flattened into readable key/value Markdown sections.
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {sections.map((section) => (
                    <div
                      key={section.id}
                      className="grid gap-2 rounded-lg border border-border bg-muted/20 p-2 sm:grid-cols-[1fr_1fr_auto]"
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
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!selectedPage}
                onClick={() => void copyMarkdown()}
              >
                {copied ? (
                  <Check aria-hidden="true" />
                ) : (
                  <Copy aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy Markdown"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {preview.error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
            >
              <span className="mt-0.5 inline-block size-2 shrink-0 rounded-full bg-destructive" />
              <div>
                <p className="m-0 font-medium text-foreground">
                  Could not generate preview
                </p>
                <p className="m-0 break-words text-muted-foreground">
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
                      size="xs"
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
                  <div className="flex items-center gap-2 text-muted-foreground text-xs">
                    <FileText className="size-3.5" aria-hidden="true" />
                    Markdown source
                  </div>
                  <pre className="m-0 max-h-125 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-background p-3 font-mono text-xs leading-relaxed">
                    {selectedPage?.markdown}
                  </pre>
                </div>

                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex items-center gap-2 text-muted-foreground text-xs">
                    <Eye className="size-3.5" aria-hidden="true" />
                    Rendered preview
                  </div>
                  <div className="max-h-125 overflow-auto rounded-lg border border-border bg-muted/20 p-4">
                    {selectedPage ? (
                      <MarkdownPreview markdown={selectedPage.markdown} />
                    ) : null}
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {!preview.error && preview.pages.length === 0 ? (
            <div className="rounded-lg border border-border border-dashed bg-muted/20 px-4 py-8 text-center">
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
    </div>
  );
}
