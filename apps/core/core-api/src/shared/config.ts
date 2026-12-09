/** Public route prefix owned by core-api. Caddy forwards it unchanged. */
export const API_PREFIX = "/api";

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

/** account-api internal API, used by the admin CLI. */
export function accountInternalUrl(): string {
  return trimTrailingSlash(process.env.ACCOUNT_INTERNAL_URL?.trim() ?? "");
}

/** Bearer secret for account-api's `/api/internal/*` routes. */
export function accountInternalSecret(): string {
  return process.env.ACCOUNT_INTERNAL_SECRET?.trim() ?? "";
}

/** Origin of the account app (IAM), e.g. `https://iam.example.com`. */
function accountWebOrigin(issuer: string): string {
  if (!issuer) return "";
  try {
    return new URL(issuer).origin;
  } catch {
    return "";
  }
}

const accountIssuer = trimTrailingSlash(
  process.env.ACCOUNT_ISSUER?.trim() ?? "",
);
const accountWebUrl = accountWebOrigin(accountIssuer);

export const adminAuthConfig = {
  accountIssuer,
  /// Profile page of the signed-in account, opened from the core UI footer.
  accountUrl: accountWebUrl ? `${accountWebUrl}/account` : "",
  publicUrl: trimTrailingSlash(process.env.NEUXUS_URL?.trim() ?? ""),
  clientId: process.env.NEUXUS_CLIENT_ID?.trim() || "neuxus",
  clientSecret: process.env.NEUXUS_CLIENT_SECRET?.trim() ?? "",
  sessionSecret: process.env.NEUXUS_SESSION_SECRET?.trim() ?? "",
  sessionTtlSeconds: 60 * 60 * 24 * 7,
  refreshSkewSeconds: 60,
} as const;

export const adminAuthConfigured =
  adminAuthConfig.accountIssuer.length > 0 &&
  adminAuthConfig.publicUrl.length > 0 &&
  adminAuthConfig.clientSecret.length > 0 &&
  adminAuthConfig.sessionSecret.length > 0;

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
