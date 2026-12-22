import { type ApiInit, requestJson } from "@/shared/lib/http";
import { currentCsrfToken } from "./auth-store";

export { ApiError } from "@/shared/lib/http";

const DEFAULT_API_URL = "http://localhost:3103/api";

export function apiBaseUrl(): string {
  let configured: string | undefined;
  try {
    configured = process.env.PUBLIC_API_URL?.trim();
  } catch {
    // Bun leaves unset `PUBLIC_*` lookups as runtime `process.env` access.
  }
  return (configured || DEFAULT_API_URL).replace(/\/$/, "");
}

export function apiFetch<T>(path: string, init?: ApiInit): Promise<T> {
  return requestJson<T>(apiBaseUrl(), path, {
    ...init,
    credentials: "include",
    csrfToken: currentCsrfToken(),
  });
}
