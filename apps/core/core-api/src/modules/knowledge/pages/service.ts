import { createHash } from "node:crypto";
import { isoFromDate } from "../../../shared/serialize.ts";
import { computeSourceBuildHash } from "../build-hash.ts";
import { Chunkifier, ChunkifierSettings } from "../chunkifier/index.ts";
import { Embedder } from "../embedder/index.ts";
import { type ParentMeta, parseParentMeta } from "../meta.ts";
import {
  findChildrenByPage,
  findChildrenNeedingEmbedding,
  findChildVectorsByPage,
  writeChildEmbedding,
} from "./dal/children.dal.ts";
import {
  chunkTreeRows,
  findPageDetailRow,
  findPageHashes,
  listPageBodiesByIds,
  listPageBuildInputs,
  listPageSummaries,
  listParentBuildHashes,
  replacePageChunks,
  upsertPage,
} from "./dal/pages.dal.ts";
import { findParentsByPage } from "./dal/parents.dal.ts";
import { restorableVectorsByHash } from "./vector-reuse.ts";

export type PageHashFields = {
  title: string;
  tags: string[];
  body: string;
};

export type KnowledgePageListItem = {
  knowledgeBaseId: string;
  id: string;
  title: string;
  tags: string[];
  contentHash: string;
  updatedAt: string | null;
  parentCount: number;
  childCount: number;
};

export type KnowledgeChildInspect = {
  id: string;
  childIndex: number;
  text: string;
  embeddingModel: string | null;
  embeddedAt: string | null;
  embedded: boolean;
};

export type KnowledgeParentInspect = {
  id: string;
  parentIndex: number;
  text: string;
  /** Parsed heading metadata; null when the chunk has none. */
  meta: ParentMeta | null;
  children: KnowledgeChildInspect[];
};

export type KnowledgePageDetail = {
  knowledgeBaseId: string;
  id: string;
  title: string;
  tags: string[];
  body: string;
  contentHash: string;
  metaHash: string | null;
  updatedAt: string | null;
  parents: KnowledgeParentInspect[];
};

export type SaveKnowledgePageInput = {
  locale: string;
  knowledgeBaseId: string;
  id: string;
  title: string;
  tags: string[];
  body: string;
  /** sha256 of the sibling `*.meta.yaml` bytes, or null when absent. */
  metaHash: string | null;
};

export type SaveKnowledgePageResult = {
  contentHash: string;
  skipped: boolean;
};

export type ChunkifyPagesOptions = {
  /** Called after each page's tree is written. */
  onPageProgress?: (processed: number, total: number) => void;
  /** Called after each embedding batch. */
  onEmbedProgress?: (processed: number, total: number) => void;
};

export type ChunkifyPagesResult = {
  pagesProcessed: number;
  /** Pages chunkified to an empty tree (empty body). */
  pagesSkipped: number;
};

export abstract class Page {
  /** Stable page skip-gate hash. @see docs/modern-knowledge-base-design/02-ingest.md */
  static pageContentHash(fields: PageHashFields): string {
    const payload = JSON.stringify({
      title: fields.title,
      tags: [...fields.tags].sort(),
      body: fields.body,
    });
    return createHash("sha256").update(payload).digest("hex");
  }

  /** All `kb_corpus_pages` of one knowledge base for admin inspect. No `body`. */
  static async list(knowledgeBaseId: string): Promise<KnowledgePageListItem[]> {
    const summaries = await listPageSummaries(knowledgeBaseId);

    return summaries.map((summary) => ({
      knowledgeBaseId: summary.knowledge_base_id,
      id: summary.id,
      title: summary.title ?? "",
      tags: Array.isArray(summary.tags) ? summary.tags.map(String) : [],
      contentHash: summary.content_hash ?? "",
      updatedAt: isoFromDate(summary.updated_at),
      parentCount: summary.parent_count,
      childCount: summary.child_count,
    }));
  }

  /**
   * One page plus parent/child tree for admin inspect. No embedding vectors.
   */
  static async findById(
    knowledgeBaseId: string,
    pageId: string,
  ): Promise<KnowledgePageDetail | null> {
    const page = await findPageDetailRow(knowledgeBaseId, pageId);
    if (!page) return null;

    const parentRows = await findParentsByPage(knowledgeBaseId, pageId);
    const childRows = await findChildrenByPage(knowledgeBaseId, pageId);

    const childrenByParentId = new Map<string, KnowledgeChildInspect[]>();
    for (const child of childRows) {
      const siblings = childrenByParentId.get(child.parent_id) ?? [];
      siblings.push({
        id: child.id,
        childIndex: child.child_index,
        text: child.text ?? "",
        embeddingModel: child.embedding_model,
        embeddedAt: isoFromDate(child.embedded_at),
        embedded: child.embedded,
      });
      childrenByParentId.set(child.parent_id, siblings);
    }

    const parents: KnowledgeParentInspect[] = parentRows.map((parent) => {
      const children = (childrenByParentId.get(parent.id) ?? []).slice();
      children.sort((a, b) => a.childIndex - b.childIndex);
      return {
        id: parent.id,
        parentIndex: parent.parent_index,
        text: parent.text ?? "",
        meta: parseParentMeta(parent.meta),
        children,
      };
    });

    return {
      knowledgeBaseId: page.knowledge_base_id,
      id: page.id,
      title: page.title ?? "",
      tags: Array.isArray(page.tags) ? page.tags.map(String) : [],
      body: page.body ?? "",
      contentHash: page.content_hash ?? "",
      metaHash: page.meta_hash,
      updatedAt: isoFromDate(page.updated_at),
      parents,
    };
  }

  /**
   * Upsert `kb_corpus_pages` unless `content_hash` and `meta_hash` already match
   * (skip gate — no rewrite). Chunk trees are built by `chunkifyPages`, not
   * here; children embeddings are written by `chunkifyPages`.
   * @see docs/modern-knowledge-base-design/02-ingest.md
   * @see docs/modern-knowledge-base-design/appendix-a-data-model.md
   */
  static async save(
    input: SaveKnowledgePageInput,
  ): Promise<SaveKnowledgePageResult> {
    const contentHash = Page.pageContentHash({
      title: input.title,
      tags: input.tags,
      body: input.body,
    });

    const stored = await findPageHashes(input.knowledgeBaseId, input.id);
    if (
      stored &&
      stored.content_hash === contentHash &&
      stored.locale === input.locale &&
      stored.meta_hash === input.metaHash
    ) {
      return { contentHash, skipped: true };
    }

    await upsertPage({
      locale: input.locale,
      knowledgeBaseId: input.knowledgeBaseId,
      id: input.id,
      title: input.title,
      tags: input.tags,
      body: input.body,
      contentHash,
      metaHash: input.metaHash,
    });

    return { contentHash, skipped: false };
  }

  /**
   * Rebuild the parent/child tree for pages whose `source_build_hash` differs
   * from the current inputs: `content_hash`, resolved chunk knobs, embedding
   * model, or `CHUNKIFIER_VERSION`. A child whose text hash and embedding model
   * still match keeps its stored vector; the rest are embedded after every
   * stale tree is written.
   *
   * @see docs/modern-knowledge-base-design/03.1-chunkify.md
   */
  static async chunkifyPages(
    knowledgeBaseId: string,
    options?: ChunkifyPagesOptions,
  ): Promise<ChunkifyPagesResult> {
    const chunkOptions = await ChunkifierSettings.load(knowledgeBaseId);
    const { currentModel, embed } = await Embedder.resolve();

    const inputs = await listPageBuildInputs(knowledgeBaseId);
    const storedRows = await listParentBuildHashes(knowledgeBaseId);
    const storedByPage = new Map<string, Set<string>>();
    for (const row of storedRows) {
      const hashes = storedByPage.get(row.page_id) ?? new Set<string>();
      hashes.add(row.source_build_hash);
      storedByPage.set(row.page_id, hashes);
    }

    const expectedByPage = new Map<string, string>();
    const staleIds: string[] = [];
    for (const page of inputs) {
      const expected = computeSourceBuildHash({
        contentHash: page.content_hash,
        options: chunkOptions,
        embeddingModel: currentModel,
      });
      expectedByPage.set(page.id, expected);
      if (!storedByPage.get(page.id)?.has(expected)) staleIds.push(page.id);
    }

    const pages = await listPageBodiesByIds(knowledgeBaseId, staleIds);

    let pagesProcessed = 0;
    let pagesSkipped = 0;

    for (const page of pages) {
      const vectors = restorableVectorsByHash(
        await findChildVectorsByPage(knowledgeBaseId, page.id),
        currentModel,
      );
      const chunks = Chunkifier.chunkify(page.body, chunkOptions);
      const expected =
        expectedByPage.get(page.id) ??
        computeSourceBuildHash({
          contentHash: page.content_hash,
          options: chunkOptions,
          embeddingModel: currentModel,
        });
      const tree = chunkTreeRows(page.id, expected, chunks, vectors);
      await replacePageChunks(
        knowledgeBaseId,
        page.id,
        tree.parents,
        tree.children,
      );
      pagesProcessed += 1;
      if (chunks.parents.length === 0) pagesSkipped += 1;
      options?.onPageProgress?.(pagesProcessed, pages.length);
    }

    const children = await findChildrenNeedingEmbedding(currentModel, {
      knowledgeBaseId,
    });
    await Embedder.embedRows(children, {
      embedder: embed,
      failFast: true,
      onProgress: options?.onEmbedProgress,
      writeVector: async (row, vector) => {
        await writeChildEmbedding(
          row.knowledgeBaseId,
          row.id,
          Embedder.pgvectorLiteral(vector),
          currentModel,
        );
      },
    });

    return { pagesProcessed, pagesSkipped };
  }
}
