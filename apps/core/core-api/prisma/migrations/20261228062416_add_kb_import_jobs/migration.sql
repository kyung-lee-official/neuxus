-- CreateTable
CREATE TABLE "kb_import_jobs" (
    "id" TEXT NOT NULL,
    "knowledge_base_id" TEXT NOT NULL,
    "upload_id" TEXT NOT NULL,
    "mapping" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "phase" TEXT,
    "processed" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "lease_owner" TEXT,
    "lease_expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kb_import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "kb_import_jobs_knowledge_base_id_created_at_idx" ON "kb_import_jobs"("knowledge_base_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "kb_import_jobs_knowledge_base_id_status_idx" ON "kb_import_jobs"("knowledge_base_id", "status");

-- CreateIndex
CREATE INDEX "kb_import_jobs_status_created_at_idx" ON "kb_import_jobs"("status", "created_at");

-- AddForeignKey
ALTER TABLE "kb_import_jobs" ADD CONSTRAINT "kb_import_jobs_knowledge_base_id_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "kb_knowledge_bases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
