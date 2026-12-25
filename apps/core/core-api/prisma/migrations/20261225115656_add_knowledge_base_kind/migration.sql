-- AlterTable
ALTER TABLE "kb_knowledge_bases" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'corpus-markdown';

-- Backfill existing direct-write knowledge bases.
UPDATE "kb_knowledge_bases" SET "kind" = 'manual' WHERE "writable" = true;
