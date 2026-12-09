import { Elysia } from "elysia";
import { API_TAGS } from "../../shared/openapi.ts";
import { adminAuth } from "../admin-auth/index.ts";
import { MembersModel } from "./model.ts";
import { Members } from "./service.ts";

export const members = new Elysia({ prefix: "/members" })
  .use(adminAuth)
  .get("/", () => Members.list(), {
    requireMember: true,
    response: MembersModel.listResponse,
    detail: {
      tags: [API_TAGS.members],
      summary: "List core members",
      description:
        "Returns the admin and moderators. Available to every member.",
    },
  })
  .get("/candidates", ({ query }) => Members.candidates(query.query), {
    requireMember: true,
    query: MembersModel.candidatesQuery,
    response: MembersModel.candidatesResponse,
    detail: {
      tags: [API_TAGS.members],
      summary: "Search account users to add",
      description:
        "Fuzzy account-app search by email or name, excluding accounts that are already members.",
    },
  })
  .post("/", ({ body }) => Members.add(body.accountUserId), {
    requireMember: true,
    body: MembersModel.addBody,
    response: {
      201: MembersModel.memberResponse,
    },
    detail: {
      tags: [API_TAGS.members],
      summary: "Add a moderator",
      description:
        "Adds an existing account-app user as a moderator. Any member may add another moderator.",
    },
  })
  .delete(
    "/:accountUserId",
    ({ member, params }) => Members.remove(member, params.accountUserId),
    {
      requireAdmin: true,
      params: MembersModel.accountUserIdParams,
      response: MembersModel.deleteResponse,
      detail: {
        tags: [API_TAGS.members],
        summary: "Remove a moderator",
        description:
          "Admin only. The admin account itself cannot be removed; transfer the role first.",
      },
    },
  )
  .post(
    "/:accountUserId/transfer",
    ({ member, params }) => Members.transferAdmin(member, params.accountUserId),
    {
      requireAdmin: true,
      params: MembersModel.accountUserIdParams,
      response: MembersModel.transferredResponse,
      detail: {
        tags: [API_TAGS.members],
        summary: "Transfer the admin role",
        description:
          "Admin only. Promotes an existing moderator and demotes the caller to moderator.",
      },
    },
  );
