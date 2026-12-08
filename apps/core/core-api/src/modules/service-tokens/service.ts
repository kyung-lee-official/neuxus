import { randomBytes } from "node:crypto";
import { status } from "elysia";
import {
  createServiceToken,
  deleteServiceToken,
  findServiceTokenById,
  findServiceTokenByToken,
  listServiceTokens,
  updateServiceTokenValue,
} from "./dal.ts";
import type { ServiceTokensModel } from "./model.ts";

type ServiceTokenRow = Awaited<ReturnType<typeof listServiceTokens>>[number];

function newToken(): string {
  return `nxs_${randomBytes(32).toString("base64url")}`;
}

function tokenJson(row: ServiceTokenRow) {
  return {
    id: row.id,
    name: row.name,
    token: row.token,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function duplicateError(error: unknown): never {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  ) {
    throw status(409, {
      error: "A service token with that name already exists",
    });
  }
  throw error;
}

export abstract class ServiceTokens {
  static async list() {
    const rows = await listServiceTokens();
    return { serviceTokens: rows.map(tokenJson) };
  }

  static async create(body: ServiceTokensModel["createBody"]) {
    const name = body.name.trim();
    if (!name) {
      throw status(400, { error: "name is required" });
    }

    try {
      const row = await createServiceToken(name, newToken());
      return status(201, tokenJson(row));
    } catch (error) {
      return duplicateError(error);
    }
  }

  static async rotate(id: string) {
    const existing = await findServiceTokenById(id);
    if (!existing) throw status(404, { error: "Service token not found" });

    const row = await updateServiceTokenValue(id, newToken());
    return tokenJson(row);
  }

  static async remove(id: string) {
    try {
      await deleteServiceToken(id);
      return { deleted: true as const, id };
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        (error as { code?: string }).code === "P2025"
      ) {
        throw status(404, { error: "Service token not found" });
      }
      throw error;
    }
  }

  /** Exact-match lookup used by business-route auth. */
  static async isValid(token: string): Promise<boolean> {
    return (await findServiceTokenByToken(token)) !== null;
  }
}
