const DEFAULT_CHAT_WEB_URL = "http://localhost:3005";

/** Base URL of the standalone chat SPA (`@neuxus/web-chat`). */
export function chatWebUrl(): string {
  return (
    import.meta.env.VITE_CHAT_WEB_URL?.trim() || DEFAULT_CHAT_WEB_URL
  ).replace(/\/$/, "");
}
