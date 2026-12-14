# Appendix A — Knowledge data model (knowledge bases, pages, chunks)

Relational store in **PostgreSQL**, with **pgvector** on `kb_children.embedding` and `kb_image_descriptions.embedding`.

## Entities

```text
Knowledge base ──* Page ──* Parent ──* Child (embedding)
Knowledge base ──* Page ──* Image description (embedding)
```

| Entity                | Role                                                                                                                                                                                                                             | `vector`? |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| **Knowledge base**    | Isolated knowledge set (e.g. one product); `writable` false = corpus-backed (ingest-written), true = directly written (fixed at creation). Every row is scoped to one knowledge base; searches can span multiple knowledge bases | No        |
| **Page**              | Markdown `body`: `id`, title, ingest-normalized `body`, `content_hash`, `meta_hash`                                                                                                                                              | No        |
| **Parent**            | Generation slice of `body`; optional `meta` heading metadata; `source_build_hash` records every input the tree was built from                                                                                                    | No        |
| **Child**             | Retrieval unit                                                                                                                                                                                                                   | Yes       |
| **Image description** | Per-image caption vector; identity `(knowledge_base_id, page_id, image_path)`                                                                                                                                                    | Yes       |

- Every content table carries `knowledge_base_id`; primary and foreign keys are scoped to it (`(knowledge_base_id, id)`), and every DAL query is scoped by `knowledge_base_id`. `kb_children` also denormalizes `page_id` for its scans. A request names one or more knowledge bases via `knowledgeBaseIds`; retrieval validates each id and merges successful bases.
- A **read-only** knowledge base (`kb_knowledge_bases.writable = false`) is written only by the **ingest** stage.
- A **writable** knowledge base (`kb_knowledge_bases.writable = true`) is updated directly, never by the ingest stage, and is **text-only** (no `kb_image_descriptions`).
- On page change: delete that page's parents/children, insert the new tree.
- Each parent records `source_build_hash`: `sha256(content_hash + resolved chunk knobs + embedding model identifier + CHUNKIFIER_VERSION)`. Chunkify rebuilds a page's tree whenever the stored value differs from the freshly computed one ([03.1-chunkify.md](./03.1-chunkify.md#build-hash-and-vector-reuse)).
- `kb_children` stores no text hash. During a rebuild, `sha256(text)` is computed on the fly to reuse a stored vector whose model still matches; the hash is not persisted.
- `kb_parents.meta` is optional section metadata for backward navigation: `{ "v": 1, "heading": { "path": ["License Management", "Key Exchange"], "ordinal": 5 } }`, or `null`. `ordinal` is 0-based among all ATX headings on the page; `path.at(-1)` is the label. No URL, slug, or anchor is stored ([03.1-chunkify.md](./03.1-chunkify.md#heading-metadata)).

Keep `kb_*` namespaced apart from application tables (same database is fine).

## Tables (PostgreSQL)

Match `vector(N)` to the shared embedding model's dimensions. Apply schema changes with your usual migration process.

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE kb_knowledge_bases (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  writable   BOOLEAN NOT NULL DEFAULT false,  -- false: corpus-backed (ingest-written); true: directly written
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE kb_pages (
  knowledge_base_id TEXT NOT NULL REFERENCES kb_knowledge_bases (id) ON DELETE CASCADE,
  id                TEXT NOT NULL,
  title             TEXT NOT NULL,
  tags              TEXT[] NOT NULL DEFAULT '{}',
  body              TEXT NOT NULL,  -- markdown; ingest-normalized
  content_hash      TEXT NOT NULL,
  meta_hash         TEXT,           -- sha256 of the sibling *.meta.yaml bytes; null when absent
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (knowledge_base_id, id)
);

CREATE TABLE kb_parents (
  knowledge_base_id TEXT NOT NULL,
  id                TEXT NOT NULL,
  page_id           TEXT NOT NULL,
  parent_index      INT NOT NULL,
  text              TEXT NOT NULL,
  meta              JSONB,          -- optional chunk metadata; versioned inside: { "v": 1, "heading": { "path": [...], "ordinal": n } }; null when absent
  source_build_hash TEXT NOT NULL,  -- sha256(content_hash + chunk knobs + embedding model + CHUNKIFIER_VERSION)
  PRIMARY KEY (knowledge_base_id, id),
  UNIQUE (knowledge_base_id, page_id, parent_index),
  FOREIGN KEY (knowledge_base_id, page_id)
    REFERENCES kb_pages (knowledge_base_id, id) ON DELETE CASCADE
);

CREATE TABLE kb_children (
  knowledge_base_id TEXT NOT NULL,
  id                TEXT NOT NULL,
  parent_id         TEXT NOT NULL,
  page_id           TEXT NOT NULL,
  child_index       INT NOT NULL,
  text              TEXT NOT NULL,
  embedding         vector(768),    -- adjust N to the shared embedding model
  embedding_model   TEXT,
  embedded_at       TIMESTAMPTZ,
  PRIMARY KEY (knowledge_base_id, id),
  UNIQUE (knowledge_base_id, parent_id, child_index),
  FOREIGN KEY (knowledge_base_id, parent_id)
    REFERENCES kb_parents (knowledge_base_id, id) ON DELETE CASCADE,
  FOREIGN KEY (knowledge_base_id, page_id)
    REFERENCES kb_pages (knowledge_base_id, id) ON DELETE CASCADE
);

CREATE TABLE kb_image_descriptions (
  knowledge_base_id             TEXT NOT NULL,
  page_id                       TEXT NOT NULL,
  image_path                    TEXT NOT NULL,
  image_content_hash            TEXT,           -- sha256 of the image bytes the caption was built from; caption pass; null before captioning and for ignore / manual
  policy                        TEXT NOT NULL,  -- ignore | manual | vision-captioning
  description                   TEXT,           -- null for ignore / before caption
  description_hash              TEXT,           -- sha256 of description; written with the description
  caption_model                 TEXT,           -- null for manual
  hardcoded_caption_prompt_hash TEXT,           -- sha256 of the hardcoded caption prompt
  captioned_description_hash    TEXT,           -- the description_hash the caption pass wrote
  embedding                     vector(768),    -- adjust N to the shared embedding model
  embedding_model               TEXT,
  embedded_at                   TIMESTAMPTZ,
  embed_input_hash              TEXT,           -- sha256 of the description this embedding was computed from; caption pass
  PRIMARY KEY (knowledge_base_id, page_id, image_path),
  FOREIGN KEY (knowledge_base_id, page_id)
    REFERENCES kb_pages (knowledge_base_id, id) ON DELETE CASCADE
);
```

| Concern                                        | Access                                                |
| ---------------------------------------------- | ----------------------------------------------------- |
| Page / parent / child text and metadata        | Ordinary SQL (or any ORM)                             |
| Insert / update `embedding`, similarity search | SQL against pgvector (ORM vector support is optional) |

> **No vector index by default.** Retrieval scans `kb_children.embedding` and `kb_image_descriptions.embedding` exactly — 100% recall, no tuning — which is fast at this scale. Add an HNSW index (`USING hnsw (embedding vector_cosine_ops)`) only when scaling up (large corpora or high query concurrency); accept approximate recall and the index build/maintenance cost.

> **One embed model across knowledge bases.** `vector(768)` is global: every knowledge base shares the same embedding model and dimensions.

## Corpus settings table

Per knowledge base: git remote **and** which commit line to follow. Not env. Nullable columns; **defaults live in application code**, not SQL `DEFAULT`. Missing row means **no remote** (`repo_url` null): do not clone; layout rules still apply to an explicit local checkout.

`repo_url` / `branch` are how we fetch. `last_synced_sha` is the last successful clone or pull (not vector identity). Changing the remote does not stale embeddings by itself; reading a different commit does. Do not log future credential columns.

App defaults (when null / no row): `repo_url` = none, `branch` = `main`, `last_synced_sha` = none.

```sql
CREATE TABLE kb_corpus_settings (
  knowledge_base_id TEXT PRIMARY KEY REFERENCES kb_knowledge_bases (id) ON DELETE CASCADE,
  repo_url          TEXT,
  branch            TEXT,
  last_synced_sha   TEXT
);
```

## Chunk knobs table

Per knowledge base. Nullable columns; **defaults live in application code**, not SQL `DEFAULT`.

```sql
CREATE TABLE kb_chunk_settings (
  knowledge_base_id           TEXT PRIMARY KEY REFERENCES kb_knowledge_bases (id) ON DELETE CASCADE,
  child_target_tokens         INT,
  child_hard_max_tokens       INT,
  child_overlap_tokens        INT,
  child_crumb_min_tokens      INT,
  parent_max_tokens           INT,
  fence_intro_glue_max_tokens INT,
  tokenizer_encoding          TEXT
);
```

## Retrieval knobs table

Global (one row, `id = "default"`) — retrieval knobs are query-level, not per knowledge base. Nullable columns; **defaults live in application code**, not SQL `DEFAULT`.

```sql
CREATE TABLE kb_retrieve_settings (
  id             TEXT PRIMARY KEY DEFAULT 'default',
  child_limit    INT,
  max_parents    INT,
  max_characters INT
);
```

## Model config tables

Model and provider wiring is application-level, not `kb_*`: `app_model_task_config` maps embedding and captioning tasks to catalog models, and `app_model_provider_config` holds provider connections. Synthesis models are requested per call via `model`; no `kb_*` table holds a model id.
