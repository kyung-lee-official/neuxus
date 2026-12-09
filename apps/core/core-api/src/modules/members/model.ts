import { type Static, t } from "elysia";

const role = t.Union([t.Literal("admin"), t.Literal("moderator")]);

const member = t.Object({
  accountUserId: t.String(),
  email: t.Union([t.String(), t.Null()]),
  name: t.Union([t.String(), t.Null()]),
  role,
  createdAt: t.String(),
  updatedAt: t.String(),
});

const accountUser = t.Object({
  id: t.String(),
  email: t.String(),
  name: t.String(),
  image: t.Union([t.String(), t.Null()]),
});

export const MembersModel = {
  listResponse: t.Object({
    members: t.Array(member),
  }),
  candidatesQuery: t.Object({
    query: t.Optional(t.String()),
  }),
  candidatesResponse: t.Object({
    users: t.Array(accountUser),
  }),
  addBody: t.Object({
    accountUserId: t.String({ minLength: 1 }),
  }),
  memberResponse: t.Object({
    member,
  }),
  accountUserIdParams: t.Object({
    accountUserId: t.String({ minLength: 1 }),
  }),
  deleteResponse: t.Object({
    deleted: t.Literal(true),
    accountUserId: t.String(),
  }),
  transferredResponse: t.Object({
    members: t.Array(member),
  }),
} as const;

export type MembersModel = {
  [K in keyof typeof MembersModel]: Static<(typeof MembersModel)[K]>;
};
