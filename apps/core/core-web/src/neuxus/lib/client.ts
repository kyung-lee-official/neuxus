import { type ApiInit, requestJson } from "@/shared/lib/http";
import { currentCsrfToken } from "./auth-store";

export { ApiError } from "@/shared/lib/http";

const DEFAULT_API_URL = "http://localhost:3008/api";

export function apiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim();
  return (configured || DEFAULT_API_URL).replace(/\/$/, "");
}

export function apiFetch<T>(path: string, init?: ApiInit): Promise<T> {
  return requestJson<T>(apiBaseUrl(), path, {
    ...init,
    credentials: "include",
    csrfToken: currentCsrfToken(),
  });
}
