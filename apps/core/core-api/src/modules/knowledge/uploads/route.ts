import { Elysia, status } from "elysia";
import { API_TAGS, bearerSecurity } from "../../../shared/openapi.ts";
import { adminAuth } from "../../admin-auth/index.ts";
import { UploadsModel } from "./model.ts";
import { Uploads } from "./service.ts";

const uploadDetail = {
  security: [bearerSecurity],
  tags: [API_TAGS.knowledge],
};

/**
 * Records uploads (`kb_records_uploads`), scoped to one knowledge base:
 * `/knowledge-bases/:kbId/uploads`.
 */
export const uploads = new Elysia({
  prefix: "/knowledge-bases/:kbId/uploads",
})
  .use(adminAuth)
  .get("/latest", ({ params }) => Uploads.latest(params.kbId), {
    requireMember: true,
    response: UploadsModel.latestUploadResponse,
    detail: {
      ...uploadDetail,
      summary: "Get the latest uploaded file and source",
      description:
        "Returns the latest `kb_records_uploads` metadata and its UTF-8 source text from object storage. Returns `{ upload: null, source: null }` when no file has been uploaded. 404 if the knowledge base is missing; 400 for a non-records knowledge base; 503 when OSS is not configured; 502 when the object cannot be read.",
    },
  })
  .post(
    "/",
    async ({ params, body }) =>
      status(201, await Uploads.create(params.kbId, body.file)),
    {
      requireMember: true,
      body: UploadsModel.uploadBody,
      response: {
        201: UploadsModel.uploadResponse,
      },
      detail: {
        ...uploadDetail,
        summary: "Upload a JSON or JSONL file",
        description:
          "Stores one `.json` or `.jsonl` file (max 50 MB) for a `records` knowledge base in Aliyun OSS and records metadata in `kb_records_uploads`. Does not parse or import the file. 404 if the knowledge base is missing; 400 for wrong kind or extension; 413 when too large; 503 when OSS is not configured.",
      },
    },
  );
