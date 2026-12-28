import type { ParentMeta } from "../meta.ts";

export type ChunkSpan = {
  index: number;
  text: string;
  start: number;
  end: number;
};

/** A parent slice plus its optional heading metadata (`kb_corpus_parents.meta`). */
export type ChunkParent = ChunkSpan & {
  meta: ParentMeta | null;
};

export type ChunkChild = ChunkSpan & {
  parentIndex: number;
};

export type ChunkifyResult = {
  parents: ChunkParent[];
  children: ChunkChild[];
};

export type BlockKind =
  | "heading"
  | "fence"
  | "paragraph"
  | "list"
  | "table"
  | "blockquote"
  | "hr"
  | "html"
  | "indented_code"
  | "image"
  | "blank";

export type LexBlock = {
  kind: BlockKind;
  start: number;
  end: number;
  /** ATX heading level 1–6. */
  level?: number;
  /** ATX heading text without the `#` markers or the closing hashes. */
  text?: string;
  atomic: boolean;
};
