import { type Static, t } from "elysia";

const recordsMapping = t.Object({
  recordPath: t.String(),
  idPath: t.String(),
  titlePath: t.String(),
  tagsPath: t.String(),
  localePath: t.String(),
  sections: t.Array(
    t.Object({
      heading: t.String(),
      path: t.String(),
    }),
  ),
});

const importJobStatus = t.Union([
  t.Literal("queued"),
  t.Literal("processing"),
  t.Literal("succeeded"),
  t.Literal("failed"),
]);

const importJobPhase = t.Union([
  t.Literal("load"),
  t.Literal("convert"),
  t.Literal("embed"),
  t.Literal("commit"),
]);

const importJob = t.Object({
  id: t.String(),
  knowledgeBaseId: t.String(),
  uploadId: t.String(),
  status: importJobStatus,
  phase: t.Union([importJobPhase, t.Null()]),
  processed: t.Number(),
  total: t.Number(),
  error: t.Union([t.String(), t.Null()]),
  createdAt: t.Union([t.String(), t.Null()]),
  startedAt: t.Union([t.String(), t.Null()]),
  finishedAt: t.Union([t.String(), t.Null()]),
});

/** Schemas for records embedding jobs (`kb_import_jobs`). */
export const RecordsModel = {
  embedBody: t.Object({
    mapping: recordsMapping,
  }),
  jobEnvelope: t.Object({ job: importJob }),
  statusResponse: t.Object({ job: t.Union([importJob, t.Null()]) }),
} as const;

export type RecordsModel = {
  [K in keyof typeof RecordsModel]: Static<(typeof RecordsModel)[K]>;
};
