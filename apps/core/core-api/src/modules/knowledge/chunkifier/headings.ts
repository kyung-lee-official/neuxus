/**
 * Heading metadata for chunks: which ATX heading a span belongs to and how
 * that heading nests. Offsets refer to the normalized `kb_corpus_pages.body` that
 * `lexBlocks` scanned.
 */

import { PARENT_META_VERSION, type ParentMeta } from "../meta.ts";
import type { LexBlock } from "./types.ts";

export type HeadingAt = {
  /** 0-based index among all ATX headings on the page. */
  ordinal: number;
  level: number;
  /** Heading text without the `#` markers. */
  text: string;
  /** Inclusive start offset of the heading line. */
  start: number;
  /** Ancestor headings, then this heading. */
  path: string[];
};

/** ATX headings in document order, each with its ancestor path. */
export function headingsFromBlocks(blocks: LexBlock[]): HeadingAt[] {
  const headings: HeadingAt[] = [];
  const ancestors: { level: number; text: string }[] = [];

  for (const block of blocks) {
    if (block.kind !== "heading" || block.level == null) continue;
    const text = block.text ?? "";
    while (
      ancestors.length > 0 &&
      ancestors[ancestors.length - 1]!.level >= block.level
    ) {
      ancestors.pop();
    }
    headings.push({
      ordinal: headings.length,
      level: block.level,
      text,
      start: block.start,
      path: [...ancestors.map((ancestor) => ancestor.text), text],
    });
    ancestors.push({ level: block.level, text });
  }

  return headings;
}

/**
 * Metadata for one chunk span: the nearest heading at or before the span start.
 * A span that starts before the first heading (preamble) falls back to a
 * heading inside it; a span covering no heading at all yields null.
 */
export function parentMetaBySpan(
  headings: HeadingAt[],
  span: { start: number; end: number },
): ParentMeta | null {
  let heading: HeadingAt | null = null;
  for (const candidate of headings) {
    if (candidate.start > span.start) break;
    heading = candidate;
  }
  heading ??= headings.find((candidate) => candidate.start < span.end) ?? null;
  if (!heading) return null;

  return {
    v: PARENT_META_VERSION,
    heading: { path: heading.path, ordinal: heading.ordinal },
  };
}
