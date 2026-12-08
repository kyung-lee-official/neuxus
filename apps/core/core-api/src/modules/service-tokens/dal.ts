import { getPrisma } from "../../shared/db.ts";

export function listServiceTokens() {
  return getPrisma().appServiceToken.findMany({
    orderBy: { name: "asc" },
  });
}

export function findServiceTokenById(id: string) {
  return getPrisma().appServiceToken.findUnique({ where: { id } });
}

export function findServiceTokenByToken(token: string) {
  return getPrisma().appServiceToken.findUnique({ where: { token } });
}

export function createServiceToken(name: string, token: string) {
  return getPrisma().appServiceToken.create({
    data: { name, token },
  });
}

export function updateServiceTokenValue(id: string, token: string) {
  return getPrisma().appServiceToken.update({
    where: { id },
    data: { token },
  });
}

export function deleteServiceToken(id: string) {
  return getPrisma().appServiceToken.delete({ where: { id } });
}
