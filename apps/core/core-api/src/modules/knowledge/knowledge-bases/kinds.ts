/** Knowledge-base pipeline kinds that can be created through the API. */
export const SUPPORTED_KNOWLEDGE_BASE_KINDS = [
  "corpus-markdown",
  "records",
] as const;

export type SupportedKnowledgeBaseKind =
  (typeof SUPPORTED_KNOWLEDGE_BASE_KINDS)[number];

export function isSupportedKnowledgeBaseKind(
  value: string,
): value is SupportedKnowledgeBaseKind {
  return (SUPPORTED_KNOWLEDGE_BASE_KINDS as readonly string[]).includes(value);
}
