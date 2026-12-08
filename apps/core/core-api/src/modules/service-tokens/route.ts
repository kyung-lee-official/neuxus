import { Elysia } from "elysia";
import { API_TAGS } from "../../shared/openapi.ts";
import { adminAuth } from "../admin-auth/index.ts";
import { ServiceTokensModel } from "./model.ts";
import { ServiceTokens } from "./service.ts";

export const serviceTokens = new Elysia({ prefix: "/service-tokens" })
  .use(adminAuth)
  .get("/", () => ServiceTokens.list(), {
    requireAdmin: true,
    response: ServiceTokensModel.listResponse,
    detail: {
      tags: [API_TAGS.serviceTokens],
      summary: "List client-app service tokens",
      description:
        "Returns every token in plaintext. Admin-only; the core UI reveals the full value.",
    },
  })
  .post("/", ({ body }) => ServiceTokens.create(body), {
    requireAdmin: true,
    body: ServiceTokensModel.createBody,
    response: {
      201: ServiceTokensModel.token,
    },
    detail: {
      tags: [API_TAGS.serviceTokens],
      summary: "Create a service token",
      description:
        "Creates one token for a named client app. The generated token is returned in plaintext.",
    },
  })
  .post("/:id/rotate", ({ params }) => ServiceTokens.rotate(params.id), {
    requireAdmin: true,
    params: ServiceTokensModel.idParams,
    response: ServiceTokensModel.token,
    detail: {
      tags: [API_TAGS.serviceTokens],
      summary: "Rotate a service token",
      description:
        "Replaces the token value; the previous value stops working immediately.",
    },
  })
  .delete("/:id", ({ params }) => ServiceTokens.remove(params.id), {
    requireAdmin: true,
    params: ServiceTokensModel.idParams,
    detail: {
      tags: [API_TAGS.serviceTokens],
      summary: "Delete a service token",
    },
  });
