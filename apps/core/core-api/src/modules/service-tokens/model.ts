import { type Static, t } from "elysia";

const serviceToken = t.Object({
  id: t.String(),
  name: t.String(),
  token: t.String(),
  createdAt: t.String(),
  updatedAt: t.String(),
});

export const ServiceTokensModel = {
  createBody: t.Object({
    name: t.String({ minLength: 1, maxLength: 64 }),
  }),
  idParams: t.Object({
    id: t.String(),
  }),
  token: serviceToken,
  listResponse: t.Object({
    serviceTokens: t.Array(serviceToken),
  }),
} as const;

export type ServiceTokensModel = {
  [K in keyof typeof ServiceTokensModel]: Static<
    (typeof ServiceTokensModel)[K]
  >;
};
