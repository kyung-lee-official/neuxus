const DEFAULT_CHAT_WEB_URL = "http://localhost:3011";

/** Base URL of the standalone chat SPA (`@neuxus/chat-web`). */
export function chatWebUrl(): string {
  let configured: string | undefined;
  try {
    configured = process.env.PUBLIC_CHAT_WEB_URL?.trim();
  } catch {
    // Bun leaves unset `PUBLIC_*` lookups as runtime `process.env` access.
  }
  return (configured || DEFAULT_CHAT_WEB_URL).replace(/\/$/, "");
}
