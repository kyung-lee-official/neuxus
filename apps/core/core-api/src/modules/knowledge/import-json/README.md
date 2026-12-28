# JSON import pipeline

Scope: importing JSON and JSONL into a knowledge base with
`KnowledgeBase.kind = "records"`. JSON and JSONL are input encodings for the
same `records` pipeline; they are not separate knowledge-base kinds.

## Confirmed decisions

### Data model

- The pipeline owns `kb_records` and `kb_record_chunks`; it does not use the
  corpus tables (`kb_pages`, `kb_parents`, `kb_children`,
  `kb_image_descriptions`).
- `kb_records.content` stores the rendered light Markdown/text used for
  embedding and retrieval evidence.
- `kb_record_chunks` stores embedding units. When chunking is not applied, a
  record has one chunk at `chunk_index = 0`.
- Knowledge-base source and job tables are not part of the current schema.

### UI and API surface

- Implement both the API and the `core-web` UI.
- Remove the existing demo page and its component:
  - route `/neuxus/knowledge-base/json-demo`
  - `apps/core/core-web/src/neuxus/components/json-import-demo.tsx`
  - `apps/core/core-web/src/pages/json-demo-page.tsx`
- The records knowledge-base upload page includes:
  - a file upload entry;
  - an object-shape/mapping panel matching the interaction model built in the
    demo;
  - a link to a separate conversion-rules documentation page.
- The conversion-rules documentation is written in Markdown and hosted on a
  separate page in `core-web`. Its entry point lives on the upload page.
- Uploading and importing must be asynchronous. A synchronous import operation
  is not an acceptable API or UI behavior.
- Each upload accepts exactly one file: one JSON or one JSONL file. Multi-file
  upload in a single import operation is not supported.
- Each upload is a full snapshot of the knowledge base. The import upserts
  records present in the file and deletes records that are missing from it.
- Incremental upload and merge/upsert modes are not supported.
- Do not add version labels to comments or documentation.

### Mapping contract

The import mapping keeps the shape used by the demo:

```json
{
  "recordPath": "products",
  "idPath": "sku",
  "titlePath": "name",
  "tagsPath": "category",
  "localePath": "",
  "sections": [
    { "heading": "Description", "path": "description" },
    { "heading": "Specifications", "path": "specs" },
    { "heading": "Compatibility", "path": "compatibility" }
  ]
}
```

- `recordPath` selects an array or object from a JSON document. With an empty
  path, a root array yields its items and a root object yields one record.
- For JSONL, every non-empty line is one record and `recordPath` is not used.
- **Nested or grouped record arrays are not supported.** The importer does not flatten nested arrays: only the selected array yields records; arrays inside items stay part of that record. Flatten grouped files outside neuxus before upload.
- Field paths are dot paths with bracket indices for arrays, for example
  `specs.buildVolume` and `items[0].sku`.
- `idPath`, `titlePath`, `tagsPath`, and `localePath` map record metadata.
- `sections` maps selected field paths to Markdown H2 sections with explicit
  headings.
- When `sections` is empty, the whole record is rendered recursively:
  - object keys become humanized labels and nested bullets;
  - arrays of scalars become lists;
  - arrays of objects render numbered items with nested fields;
  - nested objects recurse to arbitrary depth.
- The renderer stores light Markdown in `kb_records.content`; the conversion
  rules must be documented on the separate documentation page.

## Asynchronous import reference

The async import flow is PostgreSQL-only. It adapts the durable job, manifest,
and error pattern from
`C:\Data\user-data\projects\typescript\omni-cbd\apps\omni\src\modules\async-processing`,
without Redis or BullMQ:

- Multipart upload saves the single source file to temporary local storage.
- Job metadata, upload context, and the mapping configuration are persisted in
  PostgreSQL.
- A queued worker in `core-api` claims a job from PostgreSQL, reads the staged
  file, reports progress, and finalizes the job as complete or failed.
- Progress, terminal state, and validation errors are persisted in PostgreSQL.
- SSE reads job state and progress from PostgreSQL.
- Source files are cleaned up after processing.
- An active-job guard uses PostgreSQL rather than a Redis lock and recovers
  stale processing leases.

See [async-import-reference.md](./async-import-reference.md) for the detailed
code map and remaining adaptation questions.

## Open decisions

These items are not settled yet and must be resolved before implementation:

- `kb_import_sources`: multi-source ownership is not needed because each upload
  replaces the knowledge-base snapshot. Decide whether a minimal source/profile
  table is still wanted to persist the mapping configuration; unrelated fields
  such as format, filename, and file revision are not required.
- Mapping persistence: whether the mapping profile is stored with the source,
  submitted with each upload, or both.
- Upload/start API shape: whether one multipart request creates the job
  directly, or upload and start are separate calls.
- Job and manifest schema: exact tables and fields needed in neuxus.
- Progress delivery: periodic PostgreSQL polling over SSE, or PostgreSQL
  `LISTEN`/`NOTIFY`.
