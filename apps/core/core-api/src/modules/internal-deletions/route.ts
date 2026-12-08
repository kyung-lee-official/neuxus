import { createHmac, timingSafeEqual } from "node:crypto";
import { Elysia, status } from "elysia";
import { deletionWebhookSecret } from "../../shared/config.ts";

const MAX_CLOCK_SKEW_SECONDS = 5 * 60;

type UserDeletedPayload = {
  event?: string;
  userId?: string;
  email?: string;
  deletedAt?: string;
};

function secretsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * account-api deletion participant callback.
 *
 * neuxus intentionally performs no local cleanup when an account is deleted:
 * the admin row and any existing session are left alone. A deleted account
 * cannot sign in again, and session resolution fails once account-api rejects
 * its userinfo token.
 *
 * Reachable only on the Compose network; the public Caddy host returns 404 for
 * `/api/internal/*`. The signature is HMAC-SHA256 over
 * `<timestamp>.<raw body>`.
 */
export const internalDeletions = new Elysia().post(
  "/internal/deletions",
  async ({ request, set }) => {
    const secret = deletionWebhookSecret();
    if (!secret) {
      set.status = 503;
      return { error: "deletion_not_configured" };
    }

    const timestamp = request.headers.get("x-account-timestamp") ?? "";
    const signature = request.headers.get("x-account-signature") ?? "";
    const timestampSeconds = Number.parseInt(timestamp, 10);

    if (
      !Number.isFinite(timestampSeconds) ||
      Math.abs(Date.now() / 1000 - timestampSeconds) > MAX_CLOCK_SKEW_SECONDS
    ) {
      return status(401, { error: "invalid_timestamp" });
    }

    const raw = await request.text();
    const expected = `sha256=${createHmac("sha256", secret)
      .update(`${timestamp}.${raw}`)
      .digest("hex")}`;

    if (!signature || !secretsMatch(signature, expected)) {
      return status(401, { error: "invalid_signature" });
    }

    let payload: UserDeletedPayload;
    try {
      payload = JSON.parse(raw) as UserDeletedPayload;
    } catch {
      return status(400, { error: "invalid_json" });
    }

    if (payload.event !== "user.deleted" || !payload.userId) {
      return status(400, { error: "invalid_payload" });
    }

    // Intentionally no-op: neuxus keeps its admin allowlist and sessions.
    set.status = 204;
    return;
  },
  { parse: "none" },
);
