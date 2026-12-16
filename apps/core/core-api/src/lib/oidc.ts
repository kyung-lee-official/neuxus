import { adminAuthConfig } from "../shared/config.ts";
import { sha256Base64Url } from "./crypto.ts";

export type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  token_type?: string;
  expires_in?: number;
  scope?: string;
};

export type IdTokenClaims = {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  nonce?: string;
  iss?: string;
  aud?: string | string[];
  exp?: number;
  iat?: number;
};

export type UserInfo = {
  sub: string;
  name?: string;
  email?: string;
  email_verified?: boolean;
  picture?: string;
};

export class OidcError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "OidcError";
    this.status = status;
  }
}

export function callbackUrl(): string {
  return `${adminAuthConfig.publicUrl}/api/admin/callback`;
}

function clientAuthorization(): string {
  // RFC 6749 §2.3.1: client id and secret are form-urlencoded before Basic.
  const credentials = `${encodeURIComponent(adminAuthConfig.clientId)}:${encodeURIComponent(adminAuthConfig.clientSecret)}`;
  return `Basic ${Buffer.from(credentials).toString("base64")}`;
}

export function buildAuthorizationUrl(input: {
  state: string;
  codeVerifier: string;
  nonce: string;
}): string {
  const url = new URL(`${adminAuthConfig.accountIssuer}/oauth2/authorize`);
  const params = url.searchParams;

  params.set("response_type", "code");
  params.set("client_id", adminAuthConfig.clientId);
  params.set("redirect_uri", callbackUrl());
  params.set("scope", "openid profile email offline_access");
  params.set("state", input.state);
  params.set("nonce", input.nonce);
  params.set("code_challenge", sha256Base64Url(input.codeVerifier));
  params.set("code_challenge_method", "S256");

  return url.toString();
}

async function requestToken(
  body: Record<string, string>,
): Promise<TokenResponse> {
  const response = await fetch(
    `${adminAuthConfig.accountIssuer}/oauth2/token`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        Authorization: clientAuthorization(),
      },
      body: new URLSearchParams(body).toString(),
      signal: AbortSignal.timeout(10_000),
    },
  );

  const text = await response.text();

  if (!response.ok) {
    let rejectedGrant = false;
    try {
      rejectedGrant =
        response.status === 400 && JSON.parse(text)?.error === "invalid_grant";
    } catch {
      // A non-JSON gateway response is not an OAuth grant rejection.
    }
    throw new OidcError(
      rejectedGrant ? "invalid_grant" : "Token endpoint request failed",
      response.status,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new OidcError("token endpoint returned invalid JSON");
  }

  const token = parsed as Partial<TokenResponse>;
  if (
    typeof token.access_token !== "string" ||
    token.access_token.length === 0
  ) {
    throw new OidcError("token endpoint returned no access token");
  }

  return token as TokenResponse;
}

export function exchangeAuthorizationCode(input: {
  code: string;
  codeVerifier: string;
}): Promise<TokenResponse> {
  return requestToken({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: callbackUrl(),
    code_verifier: input.codeVerifier,
  });
}

export function refreshAccessToken(
  refreshToken: string,
): Promise<TokenResponse> {
  return requestToken({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
}

/// Reads the standard profile and email claims with the stored access token.
/// The ID token carries only `sub`; name and picture come from UserInfo.
export async function fetchUserInfo(accessToken: string): Promise<UserInfo> {
  const response = await fetch(
    `${adminAuthConfig.accountIssuer}/oauth2/userinfo`,
    {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      signal: AbortSignal.timeout(5_000),
    },
  );

  const text = await response.text();

  if (!response.ok) {
    throw new OidcError(
      `userinfo endpoint returned ${response.status}: ${text.slice(0, 200)}`,
      response.status,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new OidcError("userinfo endpoint returned invalid JSON");
  }

  const userInfo = parsed as Partial<UserInfo>;
  if (typeof userInfo.sub !== "string" || userInfo.sub.length === 0) {
    throw new OidcError("userinfo endpoint returned no subject");
  }

  return userInfo as UserInfo;
}

/// Best-effort revocation. Callers treat failures as non-fatal.
export async function revokeToken(token: string): Promise<void> {
  await fetch(`${adminAuthConfig.accountIssuer}/oauth2/revoke`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: clientAuthorization(),
    },
    body: new URLSearchParams({
      token,
      token_type_hint: "refresh_token",
    }).toString(),
    signal: AbortSignal.timeout(10_000),
  });
}

/// The token was received directly from the token endpoint over TLS, so the
/// signature is not re-verified here. The route still checks `iss`, `aud`,
/// `exp`, and `nonce`.
export function decodeIdTokenClaims(idToken: string): IdTokenClaims | null {
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;

  try {
    return JSON.parse(
      Buffer.from(parts[1] ?? "", "base64url").toString("utf8"),
    ) as IdTokenClaims;
  } catch {
    return null;
  }
}

export function validateIdTokenClaims(
  claims: IdTokenClaims,
  expectedNonce: string,
): string | null {
  if (!claims.sub) return "id token has no subject";

  if (claims.iss !== adminAuthConfig.accountIssuer) {
    return `unexpected issuer: ${claims.iss ?? "none"}`;
  }

  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes(adminAuthConfig.clientId)) {
    return "id token audience does not include this client";
  }

  if (typeof claims.exp !== "number" || claims.exp * 1000 < Date.now()) {
    return "id token is expired";
  }

  if (claims.nonce !== expectedNonce) {
    return "id token nonce does not match";
  }

  return null;
}
