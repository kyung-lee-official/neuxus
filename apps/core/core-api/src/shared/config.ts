/** Public route prefix owned by core-api. Caddy forwards it unchanged. */
export const API_PREFIX = "/api";

/** Single Postgres database for this app (`neuxus`). */
export function databaseUrl(): string {
  return process.env.DATABASE_URL?.trim() || "";
}

export function requireDatabaseUrl(): string {
  const url = databaseUrl();
  if (!url) {
    throw new Error("Missing DATABASE_URL (e.g. postgresql://…/neuxus).");
  }
  return url;
}

export function serverPort(): number {
  const raw = process.env.PORT ?? "3008";
  const port = Number.parseInt(raw, 10);
  if (!Number.isFinite(port) || port <= 0) return 3008;
  return port;
}
