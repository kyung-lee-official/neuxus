import type { AdminUser, MemberRole } from "./auth-store";
import { ApiError, apiBaseUrl, apiFetch } from "./client";

export type { MemberRole } from "./auth-store";
export { ApiError, apiBaseUrl } from "./client";

export type AdminSession = {
  user: AdminUser;
  role: MemberRole;
  /// Account-app profile page, or null when the issuer origin is unknown.
  accountUrl: string | null;
  csrfToken: string;
  expiresAt: string;
};

export type Member = {
  accountUserId: string;
  email: string | null;
  name: string | null;
  role: MemberRole;
  createdAt: string;
  updatedAt: string;
};

/** Account-app user returned by the member picker search. */
export type AccountUser = {
  id: string;
  email: string;
  name: string;
  image: string | null;
};

export async function listMembers(): Promise<Member[]> {
  const data = await apiFetch<{ members: Member[] }>("/admin/members");
  return data.members ?? [];
}

export async function searchMemberCandidates(
  query: string,
): Promise<AccountUser[]> {
  const qs = new URLSearchParams({ query }).toString();
  const data = await apiFetch<{ users: AccountUser[] }>(
    `/admin/members/candidates?${qs}`,
  );
  return data.users ?? [];
}

export async function addMember(accountUserId: string): Promise<Member> {
  const data = await apiFetch<{ member: Member }>("/admin/members", {
    method: "POST",
    body: JSON.stringify({ accountUserId }),
  });
  return data.member;
}

export async function removeMember(
  accountUserId: string,
): Promise<{ deleted: true; accountUserId: string }> {
  return apiFetch<{ deleted: true; accountUserId: string }>(
    `/admin/members/${encodeURIComponent(accountUserId)}`,
    { method: "DELETE" },
  );
}

export async function transferAdminRole(
  accountUserId: string,
): Promise<Member[]> {
  const data = await apiFetch<{ members: Member[] }>(
    `/admin/members/${encodeURIComponent(accountUserId)}/transfer`,
    { method: "POST" },
  );
  return data.members ?? [];
}

export type ServiceToken = {
  id: string;
  name: string;
  token: string;
  createdAt: string;
  updatedAt: string;
};

export async function listServiceTokens(): Promise<ServiceToken[]> {
  const data = await apiFetch<{ serviceTokens: ServiceToken[] }>(
    "/admin/service-tokens",
  );
  return data.serviceTokens ?? [];
}

export async function createServiceToken(input: {
  name: string;
}): Promise<ServiceToken> {
  return apiFetch<ServiceToken>("/admin/service-tokens", {
    method: "POST",
    body: JSON.stringify({ name: input.name }),
  });
}

export async function rotateServiceToken(id: string): Promise<ServiceToken> {
  return apiFetch<ServiceToken>(
    `/admin/service-tokens/${encodeURIComponent(id)}/rotate`,
    { method: "POST" },
  );
}

export async function deleteServiceToken(
  id: string,
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `/admin/service-tokens/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export async function getAdminSession(): Promise<AdminSession> {
  return apiFetch<AdminSession>("/admin/session");
}

export async function logoutAdmin(): Promise<void> {
  await apiFetch<null>("/admin/logout", { method: "POST" });
}

export const UserQueryKey = {
  AdminSession: ["neuxus-admin-session"] as const,
  ServiceTokens: ["service-tokens"] as const,
  Members: ["members"] as const,
  MemberCandidates: (query: string) =>
    ["members", "candidates", query] as const,
  ModelConfig: ["model-providers"] as const,
  TaskModelMap: ["server-setting", "task-model-map"] as const,
  KnowledgeBases: ["knowledge-bases"] as const,
  CorpusSettings: (knowledgeBaseId: string) =>
    ["knowledge-bases", knowledgeBaseId, "corpus", "settings"] as const,
  LogSettings: ["log", "settings"] as const,
  Logs: (filters: { level?: string; name?: string; q?: string }) =>
    ["log", "entries", filters] as const,
  RetrieveSettings: ["retriever", "settings"] as const,
  KnowledgePages: (knowledgeBaseId: string) =>
    ["knowledge-bases", knowledgeBaseId, "pages"] as const,
  KnowledgePage: (knowledgeBaseId: string, id: string) =>
    ["knowledge-bases", knowledgeBaseId, "pages", id] as const,
  KnowledgeImages: (knowledgeBaseId: string) =>
    ["knowledge-bases", knowledgeBaseId, "images"] as const,
  LatestKnowledgeUpload: (knowledgeBaseId: string) =>
    ["knowledge-bases", knowledgeBaseId, "uploads", "latest"] as const,
  RecordsEmbedStatus: (knowledgeBaseId: string) =>
    ["knowledge-bases", knowledgeBaseId, "records", "embed"] as const,
  RecordsMapping: (knowledgeBaseId: string) =>
    ["knowledge-bases", knowledgeBaseId, "records", "mapping"] as const,
} as const;

export type NukeTarget = "app";

export async function nukeDatabase(input: {
  apiKey: string;
  target?: NukeTarget;
}): Promise<{ ok: boolean; nuked: boolean; target: NukeTarget }> {
  const target = input.target ?? "app";
  return apiFetch<{ ok: boolean; nuked: boolean; target: NukeTarget }>(
    "/admin/server-setting/nuke",
    {
      method: "POST",
      apiKey: input.apiKey,
      body: JSON.stringify({ target }),
    },
  );
}

// --- Model providers (catalog + per-provider connections + diagnostics) ---

export type ModelCapability = "embedding" | "text" | "vision";

export type ModelInfo = {
  identifier: string;
  modelId: string;
  displayName: string;
  capabilities: {
    embedding?: true;
    text?: true;
    vision?: true;
  };
  defaults: {
    contextWindowTokens?: number;
    maxOutputTokens?: number;
    embeddingDimensions?: number;
    temperature?: number;
  };
};

export type ProviderInfo = {
  id: string;
  displayName: string;
  baseUrl?: string;
  headers?: Record<string, string>;
  models: ModelInfo[];
};

export type ProvidersResponse = {
  providers: ProviderInfo[];
};

export async function getProviders(apiKey: string): Promise<ProvidersResponse> {
  return apiFetch<ProvidersResponse>("/admin/model-providers/providers", {
    apiKey,
  });
}

/** A provider's connection payload is provider-specific. */
export type ProviderConnection = Record<string, unknown>;

export type ProviderConnectionResponse = {
  providerId: string;
  connection: ProviderConnection | null;
};

export async function getProviderConnection(
  apiKey: string,
  providerId: string,
): Promise<ProviderConnectionResponse> {
  return apiFetch<ProviderConnectionResponse>(
    `/admin/model-providers/providers/${encodeURIComponent(providerId)}/connection`,
    { apiKey },
  );
}

export async function putProviderConnection(input: {
  apiKey: string;
  providerId: string;
  connection: ProviderConnection;
}): Promise<ProviderConnectionResponse> {
  return apiFetch<ProviderConnectionResponse>(
    `/admin/model-providers/providers/${encodeURIComponent(input.providerId)}/connection`,
    {
      method: "PUT",
      apiKey: input.apiKey,
      body: JSON.stringify({ connection: input.connection }),
    },
  );
}

export async function deleteProviderConnection(input: {
  apiKey: string;
  providerId: string;
}): Promise<{ providerId: string; deleted: true }> {
  return apiFetch<{ providerId: string; deleted: true }>(
    `/admin/model-providers/providers/${encodeURIComponent(input.providerId)}/connection`,
    { method: "DELETE", apiKey: input.apiKey },
  );
}

/** Fetch each provider's saved connection, keyed by provider id. */
export async function getProviderConnections(
  apiKey: string,
  providerIds: readonly string[],
): Promise<Record<string, ProviderConnection | null>> {
  const entries = await Promise.all(
    providerIds.map(
      async (providerId) =>
        [
          providerId,
          (await getProviderConnection(apiKey, providerId)).connection,
        ] as const,
    ),
  );
  return Object.fromEntries(entries);
}

export type EmbedTestResult = {
  embedding: number[];
  modelId: string;
  dim: number;
  inputText: string;
};

export async function testEmbed(input: {
  apiKey: string;
  providerId: string;
  modelId: string;
}): Promise<EmbedTestResult> {
  return apiFetch<EmbedTestResult>(
    `/admin/model-providers/providers/${encodeURIComponent(input.providerId)}/test/embed`,
    {
      method: "POST",
      apiKey: input.apiKey,
      body: JSON.stringify({ modelId: input.modelId }),
    },
  );
}

export type TextTestResult = {
  modelId: string;
  response: string;
};

export async function testChat(input: {
  apiKey: string;
  providerId: string;
  modelId: string;
}): Promise<TextTestResult> {
  return apiFetch<TextTestResult>(
    `/admin/model-providers/providers/${encodeURIComponent(input.providerId)}/test/chat`,
    {
      method: "POST",
      apiKey: input.apiKey,
      body: JSON.stringify({ modelId: input.modelId }),
    },
  );
}

export async function testImage(input: {
  apiKey: string;
  providerId: string;
  modelId: string;
}): Promise<TextTestResult> {
  return apiFetch<TextTestResult>(
    `/admin/model-providers/providers/${encodeURIComponent(input.providerId)}/test/image`,
    {
      method: "POST",
      apiKey: input.apiKey,
      body: JSON.stringify({ modelId: input.modelId }),
    },
  );
}

// --- Task-model map (which model serves each app task) ---

export type TaskId = "embedding" | "text-synthesis" | "md-image-captioning";

/** Task id -> catalog model identifier (lowercase providerId::modelId), or null. */
export type TaskLinks = Record<TaskId, string | null>;

export type TaskModelMapResponse = {
  tasks: TaskLinks;
};

export async function getTaskModelMap(
  apiKey: string,
): Promise<TaskModelMapResponse> {
  return apiFetch<TaskModelMapResponse>(
    "/admin/server-setting/task-model-map",
    {
      apiKey,
    },
  );
}

export async function putTaskModelMap(input: {
  apiKey: string;
  tasks: Partial<TaskLinks>;
}): Promise<TaskModelMapResponse> {
  return apiFetch<TaskModelMapResponse>(
    "/admin/server-setting/task-model-map",
    {
      method: "PUT",
      apiKey: input.apiKey,
      body: JSON.stringify({ tasks: input.tasks }),
    },
  );
}

export type RetrieveSettings = {
  childLimit: number | null;
  maxParents: number | null;
  maxCharacters: number | null;
  defaults: {
    childLimit: number;
    maxParents: number;
    maxCharacters: number;
  };
};

export async function getRetrieveSettings(
  apiKey: string,
): Promise<RetrieveSettings> {
  return apiFetch<RetrieveSettings>("/admin/retriever/settings", {
    apiKey,
  });
}

export async function putRetrieveSettings(input: {
  apiKey: string;
  settings: {
    childLimit: number | null;
    maxParents: number | null;
    maxCharacters: number | null;
  };
}): Promise<RetrieveSettings> {
  return apiFetch<RetrieveSettings>("/admin/retriever/settings", {
    method: "PUT",
    apiKey: input.apiKey,
    body: JSON.stringify(input.settings),
  });
}

export async function resetRetrieveSettings(
  apiKey: string,
): Promise<RetrieveSettings> {
  return apiFetch<RetrieveSettings>("/admin/retriever/settings/reset", {
    method: "POST",
    apiKey,
  });
}

export type LogSink = "console" | "postgres";

export type LogSettings = {
  sinks: readonly LogSink[];
  queueSize: number | null;
  drainTimeoutMs: number | null;
  pretty: boolean | null;
  defaults: {
    sinks: readonly LogSink[];
    queueSize: number;
    drainTimeoutMs: number;
    pretty: boolean;
  };
  availableSinks: readonly LogSink[];
};

export async function getLogSettings(apiKey: string): Promise<LogSettings> {
  return apiFetch<LogSettings>("/admin/log/settings", { apiKey });
}

export async function putLogSettings(input: {
  apiKey: string;
  settings: {
    sinks: readonly LogSink[] | null;
    queueSize: number | null;
    drainTimeoutMs: number | null;
    pretty: boolean | null;
  };
}): Promise<LogSettings> {
  return apiFetch<LogSettings>("/admin/log/settings", {
    method: "PUT",
    apiKey: input.apiKey,
    body: JSON.stringify(input.settings),
  });
}

export async function resetLogSettings(apiKey: string): Promise<LogSettings> {
  return apiFetch<LogSettings>("/admin/log/settings/reset", {
    method: "POST",
    apiKey,
  });
}

export async function purgeLogSettings(
  apiKey: string,
): Promise<{ deleted: number }> {
  return apiFetch<{ deleted: number }>("/admin/log/purge", {
    method: "POST",
    apiKey,
  });
}

export type AdminLogItem = {
  id: string;
  level: string;
  msg: string;
  name: string | null;
  userId: string | null;
  meta: unknown;
  createdAt: string;
};

export type AdminLogPage = {
  items: AdminLogItem[];
  nextCursor: string | null;
};

export function listLogs(
  apiKey: string,
  filters: {
    level?: string;
    name?: string;
    q?: string;
    from?: string;
    to?: string;
    cursor?: string | null;
  },
): Promise<AdminLogPage> {
  const params = new URLSearchParams();
  if (filters.level) params.set("level", filters.level);
  if (filters.name) params.set("name", filters.name);
  if (filters.q) params.set("q", filters.q);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.cursor) params.set("cursor", filters.cursor);
  const qs = params.toString();
  return apiFetch<AdminLogPage>(`/admin/log${qs ? `?${qs}` : ""}`, {
    apiKey,
  });
}

export type CorpusSettings = {
  repoUrl: string | null;
  branch: string | null;
  lastSyncedSha: string | null;
};

// --- Knowledge-base registry ---

export type KnowledgeBase = {
  id: string;
  name: string;
  kind: string;
  writable: boolean;
  createdAt: string | null;
};

export async function listKnowledgeBases(
  apiKey: string,
): Promise<KnowledgeBase[]> {
  const data = await apiFetch<{ knowledgeBases: KnowledgeBase[] }>(
    "/admin/knowledge-bases",
    { apiKey },
  );
  return data.knowledgeBases ?? [];
}

export async function createKnowledgeBase(input: {
  apiKey: string;
  id: string;
  name: string;
  kind?: string;
  writable?: boolean;
}): Promise<KnowledgeBase> {
  return apiFetch<KnowledgeBase>("/admin/knowledge-bases", {
    method: "POST",
    apiKey: input.apiKey,
    body: JSON.stringify({
      id: input.id,
      name: input.name,
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      ...(input.writable !== undefined ? { writable: input.writable } : {}),
    }),
  });
}

export async function updateKnowledgeBase(input: {
  apiKey: string;
  id: string;
  name?: string;
}): Promise<KnowledgeBase> {
  return apiFetch<KnowledgeBase>(
    `/admin/knowledge-bases/${encodeURIComponent(input.id)}`,
    {
      method: "PATCH",
      apiKey: input.apiKey,
      body: JSON.stringify({
        ...(input.name !== undefined ? { name: input.name } : {}),
      }),
    },
  );
}

export async function deleteKnowledgeBase(input: {
  apiKey: string;
  id: string;
}): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `/admin/knowledge-bases/${encodeURIComponent(input.id)}`,
    { method: "DELETE", apiKey: input.apiKey },
  );
}

export const RECORD_UPLOAD_MAX_BYTES = 50 * 1024 * 1024;

export type KnowledgeUpload = {
  id: string;
  knowledgeBaseId: string;
  filename: string;
  format: "json" | "jsonl";
  sizeBytes: number;
  sha256: string;
  createdAt: string | null;
};

export type LatestKnowledgeUpload = {
  upload: KnowledgeUpload | null;
  source: string | null;
};

export async function uploadKnowledgeBaseFile(input: {
  apiKey: string;
  knowledgeBaseId: string;
  file: File;
}): Promise<KnowledgeUpload> {
  const form = new FormData();
  form.append("file", input.file, input.file.name);
  return apiFetch<KnowledgeUpload>(
    `/admin/knowledge-bases/${encodeURIComponent(input.knowledgeBaseId)}/uploads`,
    {
      method: "POST",
      apiKey: input.apiKey,
      body: form,
    },
  );
}

export async function getLatestKnowledgeUpload(
  apiKey: string,
  knowledgeBaseId: string,
): Promise<LatestKnowledgeUpload> {
  return apiFetch<LatestKnowledgeUpload>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/uploads/latest`,
    { apiKey },
  );
}

export type RecordsEmbedMappingSection = {
  heading: string;
  path: string;
};

export type RecordsEmbedMapping = {
  recordPath: string;
  idPath: string;
  titlePath: string;
  tagsPath: string;
  localePath: string;
  sections: RecordsEmbedMappingSection[];
};

export type RecordsEmbedJobStatus =
  | "queued"
  | "processing"
  | "succeeded"
  | "failed";

export type RecordsEmbedJobPhase =
  | "load"
  | "convert"
  | "embed"
  | "commit"
  | null;

export type RecordsEmbedJob = {
  id: string;
  knowledgeBaseId: string;
  uploadId: string;
  status: RecordsEmbedJobStatus;
  phase: RecordsEmbedJobPhase;
  processed: number;
  total: number;
  error: string | null;
  createdAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
};

export async function getRecordsMapping(
  apiKey: string,
  knowledgeBaseId: string,
): Promise<{ mapping: RecordsEmbedMapping | null; updatedAt: string | null }> {
  return apiFetch<{
    mapping: RecordsEmbedMapping | null;
    updatedAt: string | null;
  }>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/records/mapping`,
    { apiKey },
  );
}

export async function saveRecordsMapping(input: {
  apiKey: string;
  knowledgeBaseId: string;
  mapping: RecordsEmbedMapping;
}): Promise<{ mapping: RecordsEmbedMapping; updatedAt: string | null }> {
  return apiFetch<{ mapping: RecordsEmbedMapping; updatedAt: string | null }>(
    `/admin/knowledge-bases/${encodeURIComponent(input.knowledgeBaseId)}/records/mapping`,
    {
      method: "PUT",
      apiKey: input.apiKey,
      body: JSON.stringify({ mapping: input.mapping }),
    },
  );
}

export async function startRecordsEmbed(input: {
  apiKey: string;
  knowledgeBaseId: string;
}): Promise<{ job: RecordsEmbedJob }> {
  return apiFetch<{ job: RecordsEmbedJob }>(
    `/admin/knowledge-bases/${encodeURIComponent(input.knowledgeBaseId)}/records/embed`,
    {
      method: "POST",
      apiKey: input.apiKey,
    },
  );
}

export async function getRecordsEmbedStatus(
  apiKey: string,
  knowledgeBaseId: string,
): Promise<{ job: RecordsEmbedJob | null }> {
  return apiFetch<{ job: RecordsEmbedJob | null }>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/records/embed/status`,
    { apiKey },
  );
}

/** Stay-open SSE of the latest embed job (admin session cookie). */
export async function subscribeRecordsEmbedEvents(
  _apiKey: string,
  knowledgeBaseId: string,
  onJob: (job: RecordsEmbedJob | null) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch(
    `${apiBaseUrl()}/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/records/embed/events`,
    {
      credentials: "include",
      signal,
      cache: "no-store",
    },
  );
  if (!res.ok) {
    throw new ApiError(`HTTP ${res.status}`, res.status);
  }
  if (!res.body) {
    throw new ApiError("No event stream", res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      for (const line of block.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const raw = line.slice("data:".length).trim();
        if (raw === "") continue;
        try {
          const parsed = JSON.parse(raw) as { job?: RecordsEmbedJob | null };
          onJob(parsed.job ?? null);
        } catch {
          /* ignore a truncated JSON frame */
        }
      }
    }
  }
}

export async function getCorpusSettings(
  apiKey: string,
  knowledgeBaseId: string,
): Promise<CorpusSettings> {
  return apiFetch<CorpusSettings>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/corpus/settings`,
    { apiKey },
  );
}

export async function putCorpusSettings(input: {
  apiKey: string;
  knowledgeBaseId: string;
  settings: {
    repoUrl: string | null;
    branch: string | null;
  };
}): Promise<CorpusSettings> {
  return apiFetch<CorpusSettings>(
    `/admin/knowledge-bases/${encodeURIComponent(input.knowledgeBaseId)}/corpus/settings`,
    {
      method: "PUT",
      apiKey: input.apiKey,
      body: JSON.stringify(input.settings),
    },
  );
}

export async function cloneCorpus(
  apiKey: string,
  knowledgeBaseId: string,
): Promise<CorpusSettings> {
  return apiFetch<CorpusSettings>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/corpus/clone`,
    { method: "POST", apiKey },
  );
}

export async function pullCorpus(
  apiKey: string,
  knowledgeBaseId: string,
): Promise<CorpusSettings> {
  return apiFetch<CorpusSettings>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/corpus/pull`,
    { method: "POST", apiKey },
  );
}

export type CorpusOperation =
  | "clone"
  | "pull"
  | "ingest"
  | "chunkify"
  | "caption";

export type CorpusStage =
  | "clone"
  | "fetch"
  | "checkout"
  | "merge"
  | "ingest"
  | "chunkify"
  | "caption";

export type CorpusProgress =
  | {
      phase: "receiving" | "resolving" | "checking-out";
      percent: number;
      processed?: number;
      total?: number;
    }
  | {
      phase: "chunkify" | "caption" | "embed";
      percent: number;
      processed: number;
      total: number;
    };

export type CorpusStatus = {
  running: boolean;
  operation: CorpusOperation | null;
  stage: CorpusStage | null;
  progress: CorpusProgress | null;
  lastError: string | null;
};

function parseCorpusStatus(value: unknown): CorpusStatus | null {
  if (!value || typeof value !== "object") return null;
  const row = value as {
    running?: unknown;
    operation?: unknown;
    stage?: unknown;
    progress?: unknown;
    lastError?: unknown;
  };
  if (typeof row.running !== "boolean") return null;
  const operation =
    row.operation === "clone" ||
    row.operation === "pull" ||
    row.operation === "ingest" ||
    row.operation === "chunkify" ||
    row.operation === "caption"
      ? row.operation
      : null;
  const stage =
    row.stage === "clone" ||
    row.stage === "fetch" ||
    row.stage === "checkout" ||
    row.stage === "merge" ||
    row.stage === "ingest" ||
    row.stage === "chunkify" ||
    row.stage === "caption"
      ? row.stage
      : null;
  let progress: CorpusProgress | null = null;
  if (row.progress && typeof row.progress === "object") {
    const p = row.progress as {
      phase?: unknown;
      percent?: unknown;
      processed?: unknown;
      total?: unknown;
    };
    const percent =
      typeof p.percent === "number" && Number.isFinite(p.percent)
        ? p.percent
        : null;
    const processed = typeof p.processed === "number" ? p.processed : undefined;
    const total = typeof p.total === "number" ? p.total : undefined;
    if (percent !== null) {
      if (
        p.phase === "chunkify" ||
        p.phase === "caption" ||
        p.phase === "embed"
      ) {
        if (processed !== undefined && total !== undefined) {
          progress = { phase: p.phase, percent, processed, total };
        }
      } else if (
        p.phase === "receiving" ||
        p.phase === "resolving" ||
        p.phase === "checking-out"
      ) {
        progress = { phase: p.phase, percent, processed, total };
      }
    }
  }
  if (row.lastError !== null && typeof row.lastError !== "string") return null;
  return {
    running: row.running,
    operation,
    stage,
    progress,
    lastError: row.lastError,
  };
}

export async function startIngest(
  apiKey: string,
  knowledgeBaseId: string,
): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/corpus/ingest`,
    { method: "POST", apiKey },
  );
}

export async function startChunkify(
  apiKey: string,
  knowledgeBaseId: string,
): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/corpus/chunkify`,
    { method: "POST", apiKey },
  );
}

export async function startCaption(
  apiKey: string,
  knowledgeBaseId: string,
): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/corpus/caption`,
    { method: "POST", apiKey },
  );
}

const STATUS_THROTTLE_MS = 100;

function sameCorpusStatus(a: CorpusStatus, b: CorpusStatus): boolean {
  if (
    a.running !== b.running ||
    a.operation !== b.operation ||
    a.stage !== b.stage ||
    a.lastError !== b.lastError
  ) {
    return false;
  }
  const ap = a.progress;
  const bp = b.progress;
  if (ap === null || bp === null) return ap === bp;
  return (
    ap.phase === bp.phase &&
    ap.percent === bp.percent &&
    ap.processed === bp.processed &&
    ap.total === bp.total
  );
}

type StatusSink = ((status: CorpusStatus) => void) & { flush: () => void };

/**
 * Deliver status transitions immediately; coalesce progress frames to one
 * update per `STATUS_THROTTLE_MS`. Keeps a burst of per-item progress frames
 * from scheduling hundreds of React updates in a single read.
 */
function createStatusSink(
  onStatus: (status: CorpusStatus) => void,
): StatusSink {
  let latest: CorpusStatus | null = null;
  let delivered: CorpusStatus | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    const next = latest;
    latest = null;
    if (next === null) return;
    if (delivered !== null && sameCorpusStatus(delivered, next)) return;
    delivered = next;
    onStatus(next);
  };

  const push = (status: CorpusStatus) => {
    latest = status;
    const transition =
      delivered === null ||
      delivered.running !== status.running ||
      delivered.operation !== status.operation ||
      delivered.stage !== status.stage ||
      delivered.lastError !== status.lastError;
    if (transition) {
      flush();
      return;
    }
    if (timer === null) timer = setTimeout(flush, STATUS_THROTTLE_MS);
  };

  return Object.assign(push, { flush }) as StatusSink;
}

function consumeCorpusSseBuffer(
  buffer: string,
  onStatus: (status: CorpusStatus) => void,
): string {
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() ?? "";
  for (const block of blocks) {
    for (const line of block.split("\n")) {
      if (!line.startsWith("data:")) continue;
      const raw = line.slice("data:".length).trim();
      if (raw === "") continue;
      try {
        const parsed = parseCorpusStatus(JSON.parse(raw) as unknown);
        if (parsed) onStatus(parsed);
      } catch {
        /* ignore a truncated JSON frame */
      }
    }
  }
  return rest;
}

/** One-shot current corpus status. */
export async function getCorpusStatus(
  knowledgeBaseId: string,
  signal?: AbortSignal,
): Promise<CorpusStatus> {
  const data = await apiFetch<unknown>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/corpus/status`,
    { signal },
  );
  const parsed = parseCorpusStatus(data);
  if (!parsed) throw new ApiError("Invalid corpus status response", 502);
  return parsed;
}

/** Stay-open SSE via fetch (admin session cookie). Resolves when the stream ends. */
export async function subscribeCorpusEvents(
  _apiKey: string,
  knowledgeBaseId: string,
  onStatus: (status: CorpusStatus) => void,
  signal: AbortSignal,
  onConnectionChange?: (connected: boolean) => void,
): Promise<void> {
  const res = await fetch(
    `${apiBaseUrl()}/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/corpus/events`,
    {
      credentials: "include",
      signal,
      cache: "no-store",
    },
  );
  if (!res.ok) {
    throw new ApiError(`HTTP ${res.status}`, res.status);
  }
  if (!res.body) {
    throw new ApiError("No event stream", res.status);
  }
  onConnectionChange?.(true);
  try {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const sink = createStatusSink(onStatus);
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = consumeCorpusSseBuffer(buffer, sink);
    }
    sink.flush();
  } finally {
    onConnectionChange?.(false);
  }
}

export type KnowledgeGlossaryEntry = {
  id: string;
  sourceTerm: string;
  sourceExplanation: string;
  targetLocale: string;
  targetTerm: string;
};

export const knowledgeGlossaryQueryKey = (knowledgeBaseId: string) =>
  ["knowledge-glossary", knowledgeBaseId] as const;

export function getKnowledgeGlossary(apiKey: string, knowledgeBaseId: string) {
  return apiFetch<{ entries: KnowledgeGlossaryEntry[] }>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/glossary`,
    { apiKey },
  );
}

export type KnowledgePageListItem = {
  knowledgeBaseId: string;
  id: string;
  title: string;
  tags: string[];
  contentHash: string;
  updatedAt: string | null;
  parentCount: number;
  childCount: number;
};

export type KnowledgeChildInspect = {
  id: string;
  childIndex: number;
  text: string;
  embeddingModel: string | null;
  embeddedAt: string | null;
  embedded: boolean;
};

export type KnowledgeParentInspect = {
  id: string;
  parentIndex: number;
  text: string;
  children: KnowledgeChildInspect[];
};

export type KnowledgePageDetail = {
  knowledgeBaseId: string;
  id: string;
  title: string;
  tags: string[];
  body: string;
  contentHash: string;
  metaHash: string | null;
  updatedAt: string | null;
  parents: KnowledgeParentInspect[];
};

function knowledgePageApiPath(knowledgeBaseId: string, id: string): string {
  const encoded = id
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/pages/${encoded}`;
}

export async function listKnowledgePages(
  apiKey: string,
  knowledgeBaseId: string,
): Promise<{ pages: KnowledgePageListItem[] }> {
  return apiFetch<{ pages: KnowledgePageListItem[] }>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/pages`,
    { apiKey },
  );
}

export async function getKnowledgePage(
  apiKey: string,
  knowledgeBaseId: string,
  id: string,
): Promise<KnowledgePageDetail> {
  return apiFetch<KnowledgePageDetail>(
    knowledgePageApiPath(knowledgeBaseId, id),
    { apiKey },
  );
}

export type KnowledgeImageListItem = {
  knowledgeBaseId: string;
  pageId: string;
  imagePath: string;
  policy: string;
  description: string | null;
  imageContentHash: string | null;
  captionModel: string | null;
  embeddingModel: string | null;
  embeddedAt: string | null;
  embedded: boolean;
};

export async function listKnowledgeImages(
  apiKey: string,
  knowledgeBaseId: string,
  query?: { pageId?: string; policy?: string },
): Promise<{ images: KnowledgeImageListItem[] }> {
  const params = new URLSearchParams();
  if (query?.pageId) params.set("pageId", query.pageId);
  if (query?.policy) params.set("policy", query.policy);
  const qs = params.toString();
  return apiFetch<{ images: KnowledgeImageListItem[] }>(
    `/admin/knowledge-bases/${encodeURIComponent(knowledgeBaseId)}/images${qs ? `?${qs}` : ""}`,
    { apiKey },
  );
}

export type RetrieveParentResult = {
  knowledgeBaseId: string;
  parentId: string;
  pageId: string;
  title: string;
  text: string;
  score: number;
};

export type RetrieveImageResult = {
  knowledgeBaseId: string;
  pageId: string;
  title: string;
  imagePath: string;
  description: string;
  score: number;
};

export type RetrieveChildResult = {
  knowledgeBaseId: string;
  childId: string;
  parentId: string;
  pageId: string;
  text: string;
  score: number;
};

export type RetrieveSignalsResult = {
  hits: number;
  usedParents: number;
  topScore: number | null;
  margin: number | null;
  truncated: boolean;
};

export type RetrieveWarning = {
  code: "knowledge_base_not_found" | "retrieval_failed";
  knowledgeBaseId: string;
  message: string;
};

export type RetrieveResponse = {
  requestId: string;
  knowledgeBaseIds: string[];
  searchedKnowledgeBaseIds: string[];
  warnings?: RetrieveWarning[];
  embeddingModel: string;
  latencyMs: number;
  outcome:
    | {
        kind: "hits";
        parents: RetrieveParentResult[];
        images: RetrieveImageResult[];
        children?: RetrieveChildResult[];
        signals: RetrieveSignalsResult;
      }
    | {
        kind: "no_hits";
        reason: "no_hits";
        signals: RetrieveSignalsResult;
      };
};

export async function retrieveEvidence(input: {
  locale?: string;
  apiKey: string;
  knowledgeBaseIds: string[];
  question: string;
  includeChildren?: boolean;
}): Promise<RetrieveResponse> {
  return apiFetch<RetrieveResponse>("/admin/retrieve", {
    method: "POST",
    apiKey: input.apiKey,
    body: JSON.stringify({
      knowledgeBaseIds: input.knowledgeBaseIds,
      question: input.question,
      ...(input.includeChildren ? { options: { includeChildren: true } } : {}),
      locale: input.locale,
    }),
  });
}
