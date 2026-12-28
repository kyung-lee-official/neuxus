import { randomUUID } from "node:crypto";
import { sql } from "bun";
import type { GlossaryEntry } from "./entry.ts";

export async function replaceGlossary(
  knowledgeBaseId: string,
  entries: GlossaryEntry[],
): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`SELECT id FROM kb_knowledge_bases WHERE id = ${knowledgeBaseId} FOR UPDATE`;
    await tx`DELETE FROM kb_corpus_glossary_entries WHERE knowledge_base_id = ${knowledgeBaseId}`;
    if (entries.length === 0) return;
    const rows = entries.map((entry) => ({
      id: randomUUID(),
      knowledge_base_id: knowledgeBaseId,
      source_term: entry.sourceTerm,
      source_explanation: entry.sourceExplanation,
      target_locale: entry.targetLocale,
      target_term: entry.targetTerm,
    }));
    await tx`INSERT INTO kb_corpus_glossary_entries ${tx(rows)}`;
  });
}

export async function glossaryByKnowledgeBaseIds(
  knowledgeBaseIds: string[],
): Promise<(GlossaryEntry & { id: string; knowledgeBaseId: string })[]> {
  return sql`
    SELECT id, knowledge_base_id AS "knowledgeBaseId", source_term AS "sourceTerm",
           source_explanation AS "sourceExplanation", target_locale AS "targetLocale",
           target_term AS "targetTerm"
    FROM kb_corpus_glossary_entries
    WHERE knowledge_base_id IN ${sql(knowledgeBaseIds)}
    ORDER BY knowledge_base_id, target_locale, source_term, source_explanation, target_term, id
  `;
}
