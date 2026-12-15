-- AlterTable
ALTER TABLE "kb_knowledge_bases" ADD COLUMN     "source_locale" TEXT NOT NULL DEFAULT 'en-US';

-- AlterTable
ALTER TABLE "kb_pages" ADD COLUMN     "locale" TEXT NOT NULL DEFAULT 'en-US';

-- CreateIndex
CREATE INDEX "kb_pages_knowledge_base_id_locale_idx" ON "kb_pages"("knowledge_base_id", "locale");
