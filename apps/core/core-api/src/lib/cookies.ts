import type { Cookie } from "elysia";

/// Host-only cookies for core-api's admin session. The `__Host-` prefix
/// requires `Secure`, `Path=/`, and no `Domain` attribute.
export const SESSION_COOKIE = "__Host-neuxus_session";
export const STATE_COOKIE = "__Host-neuxus_oauth_state";

export const baseCookie = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
} as const;

/// Reads a cookie value from Elysia's untyped cookie store. Missing or
/// non-string values are treated as absent.
export function readCookie(
  cookie: Record<string, { value?: unknown } | undefined>,
  name: string,
): string | undefined {
  const value = cookie[name]?.value;
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/// Deletes a cookie with the same attributes used to set it. `Cookie.remove()`
/// omits `Secure`, and browsers ignore a `__Host-` deletion without it, so the
/// session cookie would otherwise survive logout.
export function clearCookie(
  cookie: Record<string, Cookie<unknown> | undefined>,
  name: string,
): void {
  cookie[name]?.set({ ...baseCookie, value: "", maxAge: 0 });
}
