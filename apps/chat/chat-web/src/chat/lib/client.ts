import { type ApiInit, requestJson } from "@/shared/lib/http";

export { ApiError } from "@/shared/lib/http";

const DEFAULT_CHAT_API_URL = "http://localhost:3010/api";

export function chatApiBaseUrl(): string {
  const configured = import.meta.env.VITE_CHAT_API_URL?.trim();
  return (configured || DEFAULT_CHAT_API_URL).replace(/\/$/, "");
}

export function chatFetch<T>(path: string, init?: ApiInit): Promise<T> {
  return requestJson<T>(chatApiBaseUrl(), path, init);
}
