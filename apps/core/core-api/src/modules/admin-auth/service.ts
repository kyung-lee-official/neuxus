import { decryptValue, encryptValue, randomToken } from "../../lib/crypto.ts";
import {
  decodeIdTokenClaims,
  fetchUserInfo,
  type IdTokenClaims,
  OidcError,
  refreshAccessToken,
  revokeToken,
  type TokenResponse,
  type UserInfo,
} from "../../lib/oidc.ts";
import { adminAuthConfig } from "../../shared/config.ts";
import {
  createBffSession,
  deleteBffSession,
  findBffSessionById,
  updateBffSessionTokens,
} from "./dal.ts";

export type AdminUser = {
  id: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  image: string | null;
};

export type ResolvedAdminSession = {
  id: string;
  csrfToken: string;
  user: AdminUser;
  expiresAt: Date;
};

export type SessionMetadata = {
  ipAddress: string | null;
  userAgent: string | null;
};

function userFromProfile(
  userId: string,
  claims: IdTokenClaims | null,
  userInfo: UserInfo | null,
): AdminUser {
  return {
    id: userId,
    email: userInfo?.email ?? claims?.email ?? null,
    emailVerified: userInfo?.email_verified ?? claims?.email_verified === true,
    name: userInfo?.name ?? claims?.name ?? null,
    image: userInfo?.picture ?? claims?.picture ?? null,
  };
}

/// Stores the token set server-side and returns the row id that becomes the
/// `__Host-neuxus_session` cookie value.
export async function createBffSessionFromTokens(
  tokens: TokenResponse,
  claims: IdTokenClaims,
  metadata: SessionMetadata,
) {
  if (!claims.sub) {
    throw new Error("id token has no subject");
  }

  const now = Date.now();

  return createBffSession({
    userId: claims.sub,
    csrfToken: randomToken(),
    accessToken: encryptValue(tokens.access_token),
    refreshToken: tokens.refresh_token
      ? encryptValue(tokens.refresh_token)
      : null,
    idToken: tokens.id_token ? encryptValue(tokens.id_token) : null,
    accessTokenExpiresAt: new Date(now + (tokens.expires_in ?? 60 * 60) * 1000),
    expiresAt: new Date(now + adminAuthConfig.sessionTtlSeconds * 1000),
    ipAddress: metadata.ipAddress,
    userAgent: metadata.userAgent,
  });
}

async function refreshSessionTokens(sessionId: string) {
  const session = await findBffSessionById(sessionId);
  if (!session) return null;
  if (
    session.accessTokenExpiresAt.getTime() - Date.now() >=
    adminAuthConfig.refreshSkewSeconds * 1000
  ) {
    return session;
  }

  const refreshToken = session.refreshToken
    ? decryptValue(session.refreshToken)
    : null;

  if (!refreshToken) return null;

  try {
    const tokens = await refreshAccessToken(refreshToken);
    const now = Date.now();

    return updateBffSessionTokens(session.id, {
      accessToken: encryptValue(tokens.access_token),
      refreshToken: tokens.refresh_token
        ? encryptValue(tokens.refresh_token)
        : session.refreshToken,
      idToken: tokens.id_token
        ? encryptValue(tokens.id_token)
        : session.idToken,
      accessTokenExpiresAt: new Date(
        now + (tokens.expires_in ?? 60 * 60) * 1000,
      ),
    });
  } catch (error) {
    if (error instanceof OidcError && error.message === "invalid_grant") {
      // Another server may already have rotated the refresh token.
      const latest = await findBffSessionById(session.id);
      if (latest && latest.refreshToken !== session.refreshToken) return latest;
      return null;
    }
    throw error;
  }
}

/// Resolves a cookie value to a live session, refreshing the access token when
/// it is close to expiry. Returns `null` for unknown, expired, or revoked
/// sessions; the caller clears the cookie and answers 403.
const pendingRefreshes = new Map<
  string,
  ReturnType<typeof refreshSessionTokens>
>();

export async function resolveBffSession(
  sessionId: string,
): Promise<ResolvedAdminSession | null> {
  const existing = await findBffSessionById(sessionId);
  if (!existing) return null;

  if (existing.expiresAt.getTime() <= Date.now()) {
    await deleteBffSession(existing.id).catch(() => undefined);
    return null;
  }

  let session = existing;

  if (
    session.accessTokenExpiresAt.getTime() - Date.now() <
    adminAuthConfig.refreshSkewSeconds * 1000
  ) {
    let pending = pendingRefreshes.get(session.id);
    if (!pending) {
      const id = session.id;
      pending = refreshSessionTokens(id).finally(() =>
        pendingRefreshes.delete(id),
      );
      pendingRefreshes.set(id, pending);
    }
    const refreshed = await pending;
    if (!refreshed) {
      await deleteBffSession(session.id).catch(() => undefined);
      return null;
    }
    session = refreshed;
  }

  const accessToken = decryptValue(session.accessToken);
  if (!accessToken) {
    await deleteBffSession(session.id).catch(() => undefined);
    return null;
  }

  const claims = session.idToken
    ? decodeIdTokenClaims(decryptValue(session.idToken) ?? "")
    : null;

  let userInfo: UserInfo | null = null;
  try {
    userInfo = await fetchUserInfo(accessToken);

    if (userInfo.sub !== session.userId) {
      console.error("userinfo subject does not match the session");
      await deleteBffSession(session.id).catch(() => undefined);
      return null;
    }
  } catch (error) {
    // A rejected token or missing account means the user is no longer valid.
    // Do not keep the admin session alive in that case.
    if (
      error instanceof OidcError &&
      (error.status === 401 || error.status === 403)
    ) {
      await deleteBffSession(session.id).catch(() => undefined);
      return null;
    }

    // Keep the session usable if account-api is temporarily unavailable; the
    // ID token still proves the subject.
    console.error("failed to read neuxus admin userinfo", error);
  }

  return {
    id: session.id,
    csrfToken: session.csrfToken,
    user: userFromProfile(session.userId, claims, userInfo),
    expiresAt: session.expiresAt,
  };
}

/// Deletes the session row and revokes the refresh token at account-api.
/// Revocation failures do not prevent local cleanup.
export async function revokeBffSession(sessionId: string): Promise<void> {
  const session = await findBffSessionById(sessionId);
  if (!session) return;

  const refreshToken = session.refreshToken
    ? decryptValue(session.refreshToken)
    : null;

  if (refreshToken) {
    await revokeToken(refreshToken).catch((error) => {
      console.error("failed to revoke account-api token", error);
    });
  }

  await deleteBffSession(session.id).catch(() => undefined);
}
