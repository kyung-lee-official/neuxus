export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export type ApiInit = RequestInit & {
  /** Retained for call-site compatibility; the admin UI uses cookies now. */
  apiKey?: string;
  /** Retained for call-site compatibility; the admin UI uses cookies now. */
  authHeader?: "bearer" | "x-api-key";
  csrfToken?: string | null;
};

async function parseJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { error: text };
  }
}

export async function requestJson<T>(
  baseUrl: string,
  path: string,
  init?: ApiInit,
): Promise<T> {
  const { csrfToken, headers: initHeaders, ...rest } = init ?? {};
  const headers = new Headers(initHeaders);
  if (csrfToken) {
    headers.set("x-csrf-token", csrfToken);
  }
  if (rest.body && !headers.has("Content-Type")) {
    if (rest.body instanceof FormData) {
      // FormData sets its own multipart Content-Type with boundary.
    } else {
      headers.set("Content-Type", "application/json");
    }
  }

  const res = await fetch(`${baseUrl}${path}`, {
    credentials: "include",
    ...rest,
    headers,
    cache: "no-store",
  });
  const data = await parseJson(res);
  if (!res.ok) {
    const error =
      data && typeof data === "object"
        ? (data as { error?: unknown }).error
        : undefined;
    const message =
      typeof error === "string"
        ? error
        : error &&
            typeof error === "object" &&
            "message" in error &&
            typeof (error as { message?: unknown }).message === "string"
          ? (error as { message: string }).message
          : `HTTP ${res.status}`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}
