import { Elysia } from "elysia";
import { API_TAGS } from "../../shared/openapi.ts";
import { requestIdFrom } from "../../shared/protocol.ts";
import { adminAuth } from "../admin-auth/index.ts";
import { Retrieve } from "./service.ts";

/** Admin UI retrieval tester. Business clients use `POST /api/retrieve`. */
export const adminRetrieve = new Elysia()
  .use(adminAuth)
  .post(
    "/retrieve",
    ({ body, request }) =>
      Retrieve.retrieve({ body, requestId: requestIdFrom(request) }),
    {
      requireMember: true,
      detail: {
        tags: [API_TAGS.retrieve],
        summary: "Retrieve knowledge-base evidence (admin)",
        description:
          "Admin-only mirror of `POST /api/retrieve` for the core UI retrieval tester.",
      },
    },
  );
