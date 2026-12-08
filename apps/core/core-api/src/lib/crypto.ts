import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { adminAuthConfig } from "../shared/config.ts";

const ENCRYPTION_VERSION = "v1";
const KEY_LENGTH = 32;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function deriveKey(label: string): Buffer {
  if (adminAuthConfig.sessionSecret.length === 0) {
    throw new Error("NEUXUS_SESSION_SECRET is not configured");
  }

  return Buffer.from(
    hkdfSync(
      "sha256",
      adminAuthConfig.sessionSecret,
      "neuxus-bff",
      label,
      KEY_LENGTH,
    ),
  );
}

function encodeBase64Url(value: Buffer): string {
  return value.toString("base64url");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256Base64Url(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

/// AES-256-GCM over a UTF-8 string. Output:
/// `v1.<iv>.<tag>.<ciphertext>` with base64url parts.
export function encryptValue(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(
    "aes-256-gcm",
    deriveKey("token-encryption"),
    iv,
  );
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    ENCRYPTION_VERSION,
    encodeBase64Url(iv),
    encodeBase64Url(tag),
    encodeBase64Url(ciphertext),
  ].join(".");
}

export function decryptValue(value: string): string | null {
  const [version, ivPart, tagPart, ciphertextPart] = value.split(".");
  if (
    version !== ENCRYPTION_VERSION ||
    !ivPart ||
    !tagPart ||
    !ciphertextPart
  ) {
    return null;
  }

  try {
    const iv = Buffer.from(ivPart, "base64url");
    const tag = Buffer.from(tagPart, "base64url");
    const ciphertext = Buffer.from(ciphertextPart, "base64url");

    if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) return null;

    const decipher = createDecipheriv(
      "aes-256-gcm",
      deriveKey("token-encryption"),
      iv,
    );
    decipher.setAuthTag(tag);

    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

/// HMAC-signs a JSON payload for the short-lived OAuth state cookie.
export function signState(payload: unknown): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", deriveKey("oauth-state"))
    .update(body)
    .digest("base64url");

  return `${body}.${signature}`;
}

export function verifyState<T>(value: string): T | null {
  const parts = value.split(".");
  if (parts.length !== 2) return null;

  const [body, signature] = parts;
  if (!body || !signature) return null;

  const expected = createHmac("sha256", deriveKey("oauth-state"))
    .update(body)
    .digest("base64url");

  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (actualBuffer.length !== expectedBuffer.length) return null;
  if (!timingSafeEqual(actualBuffer, expectedBuffer)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as T & { exp?: number };

    if (typeof payload.exp === "number" && payload.exp < Date.now()) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}
