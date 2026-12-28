/**
 * Optional parent chunk metadata stored in `kb_corpus_parents.meta` (JSONB).
 *
 * The shape is versioned inside the JSON so it can grow without a migration:
 * readers branch on `v` and treat an unknown version like no metadata.
 * Chunkify is the only producer; retrieval parses it into `HeadingMeta` and
 * exposes a typed `heading` on the result, never the raw blob.
 *
 * `meta` is null when the chunk has no heading: heading-less content, or a
 * chunk that only covers a preamble before the first ATX heading.
 */

export const PARENT_META_VERSION = 1 as const;

/** The ATX heading a chunk starts in. */
export type HeadingMeta = {
  /** Ancestor headings, then the chunk's own heading, in document order. */
  path: string[];
  /** 0-based index among all ATX headings on the page. */
  ordinal: number;
};

/** Version 1 of `kb_corpus_parents.meta`. */
export type ParentMeta = {
  v: typeof PARENT_META_VERSION;
  heading: HeadingMeta;
};

function recordFrom(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try {
      return recordFrom(JSON.parse(value));
    } catch {
      return null;
    }
  }
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

/**
 * Read `kb_corpus_parents.meta` written by chunkify. Returns null for absent,
 * malformed, or future-version payloads; callers then fall back to a
 * page-level link instead of failing.
 */
export function parseParentMeta(value: unknown): ParentMeta | null {
  const meta = recordFrom(value);
  if (!meta || meta.v !== PARENT_META_VERSION) return null;

  const heading = recordFrom(meta.heading);
  if (!heading || !isStringArray(heading.path)) return null;
  if (heading.path.length === 0) return null;

  const ordinal = heading.ordinal;
  if (
    typeof ordinal !== "number" ||
    !Number.isInteger(ordinal) ||
    ordinal < 0
  ) {
    return null;
  }

  return { v: PARENT_META_VERSION, heading: { path: heading.path, ordinal } };
}
