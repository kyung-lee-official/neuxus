import { Elysia, status } from "elysia";
import { clearCookie, readCookie, SESSION_COOKIE } from "../../lib/cookies.ts";
import { API_PREFIX } from "../../shared/config.ts";
import { isAdmin, resolveBffSession } from "./service.ts";

/**
 * Resolves the `__Host-neuxus_session` cookie for admin endpoints. Missing,
 * expired, non-admin, or CSRF-invalid requests get 403.
 */
export const adminAuth = new Elysia({ name: "AdminAuth" }).macro({
  requireAdmin: {
    async resolve({ cookie, request }) {
      const sessionId = readCookie(cookie, SESSION_COOKIE);
      if (!sessionId) return status(403, { error: "forbidden" });

      const session = await resolveBffSession(sessionId).catch(() => null);
      if (!session) {
        clearCookie(cookie, SESSION_COOKIE);
        return status(403, { error: "forbidden" });
      }

      if (!(await isAdmin(session.user.id))) {
        return status(403, { error: "forbidden" });
      }

      const method = request.method.toUpperCase();
      const unsafe =
        method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
      /// Logout is exempt so an expired or removed admin can still clear the
      /// session. A forced logout is a nuisance, not a privilege change.
      const isLogout =
        new URL(request.url).pathname === `${API_PREFIX}/admin/logout`;
      if (
        unsafe &&
        !isLogout &&
        request.headers.get("x-csrf-token") !== session.csrfToken
      ) {
        return status(403, { error: "forbidden" });
      }

      return { adminSession: session };
    },
  },
});
