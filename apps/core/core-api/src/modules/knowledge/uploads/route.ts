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
 * Records uploads (`kb_uploads`), scoped to one knowledge base:
 * `/knowledge-bases/:kbId/uploads`.
 */
export const uploads = new Elysia({
  prefix: "/knowledge-bases/:kbId/uploads",
})
  .use(adminAuth)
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
          "Stores one `.json` or `.jsonl` file (max 50 MB) for a `records` knowledge base in Aliyun OSS and records metadata in `kb_uploads`. Does not parse or import the file. 404 if the knowledge base is missing; 400 for wrong kind or extension; 413 when too large; 503 when OSS is not configured.",
      },
    },
  );
