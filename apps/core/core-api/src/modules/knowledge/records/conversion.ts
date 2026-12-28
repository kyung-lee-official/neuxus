/**
 * Pure JSON/JSONL -> records conversion. Mirrors the core-web conversion
 * panel so the server renders the same light Markdown the UI previews.
 */

import { type RecordsMapping, RecordsValidationError } from "./mapping.ts";

export type RecordsFormat = "json" | "jsonl";

export type ConvertedRecord = {
  id: string;
  title: string;
  locale: string;
  tags: string[];
  content: string;
};

export const MAX_RECORD_COUNT = 10_000;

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

function renderGenericFields(record: unknown, mapping: RecordsMapping): string {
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

function generateRecord(
  record: unknown,
  index: number,
  mapping: RecordsMapping,
): ConvertedRecord {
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
    locale: locale || "en-US",
    tags,
    content: `${lines.join("\n").trim()}\n`,
  };
}

function parseRecords(
  format: RecordsFormat,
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

function selectRecords(
  format: RecordsFormat,
  source: string,
  mapping: RecordsMapping,
): unknown[] {
  const parsed = parseRecords(format, source);
  if (parsed.error) {
    throw new RecordsValidationError(parsed.error);
  }

  let records: unknown[];
  if (format === "jsonl") {
    records = parsed.records;
  } else if (parsed.records.length === 0) {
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

  if (records.length === 0) {
    const selector = mapping.recordPath.trim();
    if (format === "json" && selector) {
      throw new RecordsValidationError(`No records found at "${selector}".`);
    }
    throw new RecordsValidationError("No records found in the uploaded file.");
  }
  if (records.length > MAX_RECORD_COUNT) {
    throw new RecordsValidationError(
      `Uploaded file contains more than ${MAX_RECORD_COUNT} records.`,
    );
  }
  return records;
}

function buildConvertedRecords(
  records: unknown[],
  mapping: RecordsMapping,
): ConvertedRecord[] {
  const converted = records.map((record, index) =>
    generateRecord(record, index, mapping),
  );
  const seen = new Map<string, number>();
  for (const [index, record] of converted.entries()) {
    const previous = seen.get(record.id);
    if (previous !== undefined) {
      throw new RecordsValidationError(
        `Duplicate record id "${record.id}" at records ${previous + 1} and ${index + 1}.`,
      );
    }
    seen.set(record.id, index);
  }
  return converted;
}

function hasRenderableValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.length > 0;
  if (isRecord(value)) return Object.keys(value).length > 0;
  return true;
}

/** Convert a JSON or JSONL source into light Markdown records. */
export function convertRecords(
  format: RecordsFormat,
  source: string,
  mapping: RecordsMapping,
): ConvertedRecord[] {
  return buildConvertedRecords(selectRecords(format, source, mapping), mapping);
}

/**
 * Validate a mapping against an actual uploaded source without writing
 * anything: parsing, record selection, id uniqueness, and configured field
 * paths must match at least one record value.
 */
export function validateRecordMapping(
  format: RecordsFormat,
  source: string,
  mapping: RecordsMapping,
): void {
  const records = selectRecords(format, source, mapping);
  buildConvertedRecords(records, mapping);

  const checks: Array<{ label: string; path: string }> = [];
  if (mapping.idPath) checks.push({ label: "idPath", path: mapping.idPath });
  if (mapping.titlePath) {
    checks.push({ label: "titlePath", path: mapping.titlePath });
  }
  if (mapping.tagsPath) {
    checks.push({ label: "tagsPath", path: mapping.tagsPath });
  }
  if (mapping.localePath) {
    checks.push({ label: "localePath", path: mapping.localePath });
  }
  mapping.sections.forEach((section, index) => {
    if (section.path) {
      checks.push({
        label: `sections[${index}].path`,
        path: section.path,
      });
    }
  });

  for (const check of checks) {
    const matches = records.some((record) =>
      hasRenderableValue(readPath(record, check.path)),
    );
    if (!matches) {
      throw new RecordsValidationError(
        `mapping.${check.label} ("${check.path}") does not match any value in the uploaded records.`,
      );
    }
  }
}
