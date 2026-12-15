/*
  Warnings:

  - You are about to drop the column `source_locale` on the `kb_knowledge_bases` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "kb_knowledge_bases" DROP COLUMN "source_locale",
ADD COLUMN     "default_retrieval_locale" TEXT NOT NULL DEFAULT 'en-US';
