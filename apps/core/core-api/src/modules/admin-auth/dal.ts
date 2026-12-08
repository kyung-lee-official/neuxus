import { getPrisma } from "../../shared/db.ts";

export function findBffSessionById(id: string) {
  return getPrisma().bffSession.findUnique({ where: { id } });
}

export function createBffSession(data: {
  userId: string;
  csrfToken: string;
  accessToken: string;
  refreshToken: string | null;
  idToken: string | null;
  accessTokenExpiresAt: Date;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
}) {
  return getPrisma().bffSession.create({ data });
}

export function updateBffSessionTokens(
  id: string,
  data: {
    accessToken: string;
    refreshToken: string | null;
    idToken: string | null;
    accessTokenExpiresAt: Date;
  },
) {
  return getPrisma().bffSession.update({ where: { id }, data });
}

export function deleteBffSession(id: string) {
  return getPrisma().bffSession.delete({ where: { id } });
}

export function findAdminByUserId(userId: string) {
  return getPrisma().appAdmin.findUnique({
    where: { accountUserId: userId },
  });
}
