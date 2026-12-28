import { type Static, t } from "elysia";

const uploadFormat = t.Union([t.Literal("json"), t.Literal("jsonl")]);

const upload = t.Object({
  id: t.String(),
  knowledgeBaseId: t.String(),
  filename: t.String(),
  format: uploadFormat,
  sizeBytes: t.Number(),
  sha256: t.String(),
  createdAt: t.Union([t.String(), t.Null()]),
});

/** Schemas for knowledge-base record uploads (`kb_records_uploads`). */
export const UploadsModel = {
  uploadBody: t.Object({
    file: t.File(),
  }),
  uploadResponse: upload,
  latestUploadResponse: t.Object({
    upload: t.Union([upload, t.Null()]),
    source: t.Union([t.String(), t.Null()]),
  }),
} as const;

export type UploadsModel = {
  [K in keyof typeof UploadsModel]: Static<(typeof UploadsModel)[K]>;
};
