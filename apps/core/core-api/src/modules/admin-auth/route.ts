import { Elysia, redirect } from "elysia";
import {
  baseCookie,
  clearCookie,
  readCookie,
  SESSION_COOKIE,
  STATE_COOKIE,
} from "../../lib/cookies.ts";
import { randomToken, signState, verifyState } from "../../lib/crypto.ts";
import {
  buildAuthorizationUrl,
  decodeIdTokenClaims,
  exchangeAuthorizationCode,
  validateIdTokenClaims,
} from "../../lib/oidc.ts";
import { adminAuthConfig, adminAuthConfigured } from "../../shared/config.ts";
import { Members } from "../members/service.ts";
import {
  createBffSessionFromTokens,
  resolveBffSession,
  revokeBffSession,
} from "./service.ts";

const STATE_TTL_SECONDS = 10 * 60;

type OAuthState = {
  state: string;
  nonce: string;
  codeVerifier: string;
  exp: number;
};

function authErrorUrl(reason: string): string {
  return `${adminAuthConfig.publicUrl}/?auth_error=${encodeURIComponent(reason)}`;
}

/// Admin OIDC routes.
///
///   GET  /api/admin/login    -> redirect to account-api's authorize endpoint
///   GET  /api/admin/callback -> verify state, redeem AC, store tokens, set cookie
///   GET  /api/admin/session  -> resolve the cookie into an admin user
///   POST /api/admin/logout   -> revoke RT, delete session, clear cookie
///
/// The browser only ever holds the opaque session id and a CSRF token; access,
/// refresh, and ID tokens stay encrypted in `BffSession`.
export const adminAuthRoutes = new Elysia()
  .get("/login", ({ cookie, set }) => {
    set.headers["cache-control"] = "no-store";

    if (!adminAuthConfigured) {
      set.status = 503;
      return { error: "auth_not_configured" };
    }

    const state = randomToken(24);
    const nonce = randomToken(24);
    const codeVerifier = randomToken(32);
    const payload: OAuthState = {
      state,
      nonce,
      codeVerifier,
      exp: Date.now() + STATE_TTL_SECONDS * 1000,
    };

    cookie[STATE_COOKIE]!.set({
      ...baseCookie,
      value: signState(payload),
      maxAge: STATE_TTL_SECONDS,
    });

    return redirect(buildAuthorizationUrl({ state, codeVerifier, nonce }));
  })
  .get("/callback", async ({ cookie, query, request, server, set }) => {
    set.headers["cache-control"] = "no-store";

    const rawState = readCookie(cookie, STATE_COOKIE);

    /// Clears the state cookie for terminal failures. `exchange_failed` is
    /// excluded on purpose: if the token request never reached account-api
    /// (connect timeout, DNS), a retry of this callback URL can still
    /// succeed, and `/api/admin/login` overwrites the cookie otherwise.
    const fail = (reason: string) => {
      clearCookie(cookie, STATE_COOKIE);
      return redirect(authErrorUrl(reason));
    };

    if (!adminAuthConfigured || !rawState) {
      return fail("missing_state");
    }

    const state = verifyState<OAuthState>(rawState);
    if (!state) {
      return fail("invalid_state");
    }

    if (typeof query.error === "string") {
      return fail(query.error);
    }

    const code = typeof query.code === "string" ? query.code : undefined;
    if (!code || query.state !== state.state) {
      return fail("state_mismatch");
    }

    let tokens: Awaited<ReturnType<typeof exchangeAuthorizationCode>>;
    try {
      tokens = await exchangeAuthorizationCode({
        code,
        codeVerifier: state.codeVerifier,
      });
    } catch (error) {
      console.error("failed to exchange admin authorization code", error);
      return redirect(authErrorUrl("exchange_failed"));
    }

    clearCookie(cookie, STATE_COOKIE);

    if (!tokens.id_token) {
      return redirect(authErrorUrl("missing_id_token"));
    }

    const claims = decodeIdTokenClaims(tokens.id_token);
    const invalid = claims
      ? validateIdTokenClaims(claims, state.nonce)
      : "malformed id token";

    if (!claims || invalid) {
      console.error("rejected admin id token", invalid);
      return redirect(authErrorUrl("invalid_id_token"));
    }

    if (!claims.sub) {
      return redirect(authErrorUrl("missing_subject"));
    }

    try {
      const session = await createBffSessionFromTokens(tokens, claims, {
        ipAddress: server?.requestIP(request)?.address ?? null,
        userAgent: request.headers.get("user-agent"),
      });

      cookie[SESSION_COOKIE]!.set({
        ...baseCookie,
        value: session.id,
        maxAge: adminAuthConfig.sessionTtlSeconds,
      });
    } catch (error) {
      console.error("failed to create neuxus admin session", error);
      return redirect(authErrorUrl("session_failed"));
    }

    return redirect(adminAuthConfig.publicUrl);
  })
  .get("/session", async ({ cookie, set }) => {
    set.headers["cache-control"] = "no-store";

    if (!adminAuthConfigured) {
      set.status = 503;
      return { error: "auth_not_configured" };
    }

    const sessionId = readCookie(cookie, SESSION_COOKIE);
    if (!sessionId) {
      set.status = 401;
      return { error: "unauthenticated" };
    }

    const session = await resolveBffSession(sessionId).catch(() => undefined);
    if (session === undefined) {
      set.status = 503;
      return { error: "session_unavailable" };
    }
    if (!session) {
      clearCookie(cookie, SESSION_COOKIE);
      set.status = 401;
      return { error: "unauthenticated" };
    }

    const member = await Members.forUser(session.user);
    if (!member) {
      set.status = 403;
      return { error: "not_member", user: session.user };
    }

    return {
      user: session.user,
      role: member.role,
      accountUrl: adminAuthConfig.accountUrl || null,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt.toISOString(),
    };
  })
  .post("/logout", async ({ cookie, set }) => {
    const sessionId = readCookie(cookie, SESSION_COOKIE);
    clearCookie(cookie, SESSION_COOKIE);

    if (sessionId) {
      await revokeBffSession(sessionId).catch((error) => {
        console.error("failed to revoke neuxus admin session", error);
      });
    }

    set.status = 204;
    return;
  });
