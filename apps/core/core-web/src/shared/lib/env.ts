const DEFAULT_CHAT_WEB_URL = "http://localhost:3011";

/** Base URL of the standalone chat SPA (`@neuxus/chat-web`). */
export function chatWebUrl(): string {
  return (
    import.meta.env.VITE_CHAT_WEB_URL?.trim() || DEFAULT_CHAT_WEB_URL
  ).replace(/\/$/, "");
}
