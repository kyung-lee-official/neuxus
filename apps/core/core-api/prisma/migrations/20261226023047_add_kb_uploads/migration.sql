-- CreateTable
CREATE TABLE "kb_uploads" (
    "id" TEXT NOT NULL,
    "knowledge_base_id" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "object_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kb_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "kb_uploads_knowledge_base_id_created_at_idx" ON "kb_uploads"("knowledge_base_id", "created_at");

-- AddForeignKey
ALTER TABLE "kb_uploads" ADD CONSTRAINT "kb_uploads_knowledge_base_id_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "kb_knowledge_bases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
