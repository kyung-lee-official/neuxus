/**
 * OpenAPI tag names — one per module, with finer subgroups for modules
 * that expose several endpoint families (e.g. `knowledge` splits into
 * corpus / retriever, `server-setting` into task-model-map / nuke).
 * Use these constants so every route and the global `tags` list stay in
 * sync.
 */
export const API_TAGS = {
  health: "health",
  messages: "messages",
  retrieve: "retrieve",
  models: "models",
  knowledge: "knowledge",
  knowledgeCorpus: "knowledge/corpus",
  knowledgeRetriever: "knowledge/retriever",
  modelProviders: "model-providers",
  log: "log",
  serverSettingTaskModelMap: "server-setting/task-model-map",
  serverSettingNuke: "server-setting/nuke",
  serviceTokens: "service-tokens",
  members: "members",
};

export type ApiTag = (typeof API_TAGS)[keyof typeof API_TAGS];

/** Top-level `tags` block for the OpenAPI document, ordered by module. */
export const apiTagList: { name: string; description: string }[] = [
  { name: API_TAGS.health, description: "Liveness probes" },
  {
    name: API_TAGS.messages,
    description:
      "Anthropic-compatible enriched messages: retrieval evidence injected into the current human turn",
  },
  {
    name: API_TAGS.retrieve,
    description: "Evidence-only retrieval, no LLM call",
  },
  {
    name: API_TAGS.models,
    description:
      "Catalog text models (informational; request model is ignored)",
  },
  {
    name: API_TAGS.knowledge,
    description: "Knowledge base inspection",
  },
  {
    name: API_TAGS.knowledgeCorpus,
    description:
      "Corpus checkout: remote settings, clone, pull, ingest, chunkify, caption, SSE events",
  },
  {
    name: API_TAGS.knowledgeRetriever,
    description: "Knowledge-base retrieve settings",
  },
  {
    name: API_TAGS.modelProviders,
    description:
      "Model providers: saved connections + catalog + per-model diagnostics",
  },
  {
    name: API_TAGS.log,
    description: "Log sink settings and `app_log` purge",
  },
  {
    name: API_TAGS.serverSettingTaskModelMap,
    description: "Task-model map: which catalog model serves each app task",
  },
  {
    name: API_TAGS.serverSettingNuke,
    description: "Danger zone: hard-wipe app tables",
  },
  {
    name: API_TAGS.serviceTokens,
    description: "Client-app service tokens for the business API",
  },
  {
    name: API_TAGS.members,
    description:
      "Core members: the single admin and the moderators who share the admin UI",
  },
];

/** HTTP Bearer security scheme used by every authenticated route. */
export const bearerSecurityScheme = {
  type: "http" as const,
  scheme: "bearer" as const,
  description: "Authorization: Bearer <neuxus-service-token>",
};

/** Convenience: the security requirement applied to protected routes. */
export const bearerSecurity = {
  Bearer: [],
};
