-- CreateTable
CREATE TABLE "kb_records" (
    "knowledge_base_id" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en-US',
    "title" TEXT NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "content" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "metadata" JSONB,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kb_records_pkey" PRIMARY KEY ("knowledge_base_id","id")
);

-- CreateTable
CREATE TABLE "kb_record_chunks" (
    "knowledge_base_id" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "chunk_index" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "embedding" vector,
    "embedding_model" TEXT,
    "embedded_at" TIMESTAMPTZ(6),

    CONSTRAINT "kb_record_chunks_pkey" PRIMARY KEY ("knowledge_base_id","id")
);

-- CreateIndex
CREATE INDEX "kb_records_knowledge_base_id_locale_idx" ON "kb_records"("knowledge_base_id", "locale");

-- CreateIndex
CREATE UNIQUE INDEX "kb_record_chunks_knowledge_base_id_record_id_chunk_index_key" ON "kb_record_chunks"("knowledge_base_id", "record_id", "chunk_index");

-- AddForeignKey
ALTER TABLE "kb_records" ADD CONSTRAINT "kb_records_knowledge_base_id_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "kb_knowledge_bases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kb_record_chunks" ADD CONSTRAINT "kb_record_chunks_knowledge_base_id_record_id_fkey" FOREIGN KEY ("knowledge_base_id", "record_id") REFERENCES "kb_records"("knowledge_base_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
