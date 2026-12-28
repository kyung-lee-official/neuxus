-- CreateTable
CREATE TABLE "kb_record_mappings" (
    "knowledge_base_id" TEXT NOT NULL,
    "mapping" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kb_record_mappings_pkey" PRIMARY KEY ("knowledge_base_id")
);

-- AddForeignKey
ALTER TABLE "kb_record_mappings" ADD CONSTRAINT "kb_record_mappings_knowledge_base_id_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "kb_knowledge_bases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
