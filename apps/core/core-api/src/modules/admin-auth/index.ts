import { type Context, Elysia, status } from "elysia";
import { clearCookie, readCookie, SESSION_COOKIE } from "../../lib/cookies.ts";
import { API_PREFIX } from "../../shared/config.ts";
import { Members } from "../members/service.ts";
import { resolveBffSession } from "./service.ts";

type RequestCookies = Context["cookie"];

/**
 * Resolves the `__Host-neuxus_session` cookie to a signed-in member. Missing,
 * expired, or CSRF-invalid requests get 403, as does a valid session whose
 * account is not in `app_members`. Session lookup failures get 503.
 */
async function resolveMember(cookie: RequestCookies, request: Request) {
  const sessionId = readCookie(cookie, SESSION_COOKIE);
  if (!sessionId) return null;

  const session = await resolveBffSession(sessionId).catch(() => undefined);
  if (session === undefined) return undefined;
  if (!session) {
    clearCookie(cookie, SESSION_COOKIE);
    return null;
  }

  const member = await Members.forUser(session.user);
  if (!member) return null;

  const method = request.method.toUpperCase();
  const unsafe = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  /// Logout is exempt so an expired or removed member can still clear the
  /// session. A forced logout is a nuisance, not a privilege change.
  const isLogout =
    new URL(request.url).pathname === `${API_PREFIX}/admin/logout`;
  if (
    unsafe &&
    !isLogout &&
    request.headers.get("x-csrf-token") !== session.csrfToken
  ) {
    return null;
  }

  return { memberSession: session, member };
}

/**
 * Admin authorization macros:
 *
 *   requireMember — any row in `app_members` (admin or moderator)
 *   requireAdmin  — only the single row with role `admin`
 *
 * Everything except member removal and admin transfer uses `requireMember`.
 */
export const adminAuth = new Elysia({ name: "AdminAuth" }).macro({
  requireMember: {
    async resolve({ cookie, request }) {
      const resolved = await resolveMember(cookie, request);
      if (resolved === undefined)
        return status(503, { error: "session_unavailable" });
      if (!resolved) return status(403, { error: "forbidden" });
      return resolved;
    },
  },
  requireAdmin: {
    async resolve({ cookie, request }) {
      const resolved = await resolveMember(cookie, request);
      if (resolved === undefined)
        return status(503, { error: "session_unavailable" });
      if (!resolved) return status(403, { error: "forbidden" });
      if (resolved.member.role !== "admin") {
        return status(403, { error: "forbidden" });
      }
      return resolved;
    },
  },
});
