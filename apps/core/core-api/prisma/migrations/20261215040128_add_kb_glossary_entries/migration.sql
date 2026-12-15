-- CreateTable
CREATE TABLE "kb_glossary_entries" (
    "id" TEXT NOT NULL,
    "knowledge_base_id" TEXT NOT NULL,
    "source_term" TEXT NOT NULL,
    "source_explanation" TEXT NOT NULL,
    "target_locale" TEXT NOT NULL,
    "target_term" TEXT NOT NULL,

    CONSTRAINT "kb_glossary_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "kb_glossary_entries_knowledge_base_id_target_locale_idx" ON "kb_glossary_entries"("knowledge_base_id", "target_locale");

-- AddForeignKey
ALTER TABLE "kb_glossary_entries" ADD CONSTRAINT "kb_glossary_entries_knowledge_base_id_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "kb_knowledge_bases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
