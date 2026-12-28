-- Rename knowledge-base pipeline tables so their KB type is explicit.
-- Shared tables (kb_knowledge_bases, kb_retrieve_settings) stay unchanged.

-- Rename tables
ALTER TABLE "kb_glossary_entries" RENAME TO "kb_corpus_glossary_entries";
ALTER TABLE "kb_chunk_settings" RENAME TO "kb_corpus_chunk_settings";
ALTER TABLE "kb_pages" RENAME TO "kb_corpus_pages";
ALTER TABLE "kb_parents" RENAME TO "kb_corpus_parents";
ALTER TABLE "kb_children" RENAME TO "kb_corpus_children";
ALTER TABLE "kb_image_descriptions" RENAME TO "kb_corpus_image_descriptions";
ALTER TABLE "kb_record_chunks" RENAME TO "kb_records_chunks";
ALTER TABLE "kb_uploads" RENAME TO "kb_records_uploads";
ALTER TABLE "kb_import_jobs" RENAME TO "kb_records_import_jobs";
ALTER TABLE "kb_record_mappings" RENAME TO "kb_records_mappings";

-- Rename primary keys (renames their backing indexes too)
ALTER TABLE "kb_corpus_glossary_entries" RENAME CONSTRAINT "kb_glossary_entries_pkey" TO "kb_corpus_glossary_entries_pkey";
ALTER TABLE "kb_corpus_chunk_settings" RENAME CONSTRAINT "kb_chunk_settings_pkey" TO "kb_corpus_chunk_settings_pkey";
ALTER TABLE "kb_corpus_pages" RENAME CONSTRAINT "kb_pages_pkey" TO "kb_corpus_pages_pkey";
ALTER TABLE "kb_corpus_parents" RENAME CONSTRAINT "kb_parents_pkey" TO "kb_corpus_parents_pkey";
ALTER TABLE "kb_corpus_children" RENAME CONSTRAINT "kb_children_pkey" TO "kb_corpus_children_pkey";
ALTER TABLE "kb_corpus_image_descriptions" RENAME CONSTRAINT "kb_image_descriptions_pkey" TO "kb_corpus_image_descriptions_pkey";
ALTER TABLE "kb_records_chunks" RENAME CONSTRAINT "kb_record_chunks_pkey" TO "kb_records_chunks_pkey";
ALTER TABLE "kb_records_uploads" RENAME CONSTRAINT "kb_uploads_pkey" TO "kb_records_uploads_pkey";
ALTER TABLE "kb_records_import_jobs" RENAME CONSTRAINT "kb_import_jobs_pkey" TO "kb_records_import_jobs_pkey";
ALTER TABLE "kb_records_mappings" RENAME CONSTRAINT "kb_record_mappings_pkey" TO "kb_records_mappings_pkey";

-- Rename foreign keys
ALTER TABLE "kb_corpus_glossary_entries" RENAME CONSTRAINT "kb_glossary_entries_knowledge_base_id_fkey" TO "kb_corpus_glossary_entries_knowledge_base_id_fkey";
ALTER TABLE "kb_corpus_chunk_settings" RENAME CONSTRAINT "kb_chunk_settings_knowledge_base_id_fkey" TO "kb_corpus_chunk_settings_knowledge_base_id_fkey";
ALTER TABLE "kb_corpus_pages" RENAME CONSTRAINT "kb_pages_knowledge_base_id_fkey" TO "kb_corpus_pages_knowledge_base_id_fkey";
ALTER TABLE "kb_corpus_parents" RENAME CONSTRAINT "kb_parents_knowledge_base_id_page_id_fkey" TO "kb_corpus_parents_knowledge_base_id_page_id_fkey";
ALTER TABLE "kb_corpus_children" RENAME CONSTRAINT "kb_children_knowledge_base_id_parent_id_fkey" TO "kb_corpus_children_knowledge_base_id_parent_id_fkey";
ALTER TABLE "kb_corpus_children" RENAME CONSTRAINT "kb_children_knowledge_base_id_page_id_fkey" TO "kb_corpus_children_knowledge_base_id_page_id_fkey";
ALTER TABLE "kb_corpus_image_descriptions" RENAME CONSTRAINT "kb_image_descriptions_knowledge_base_id_page_id_fkey" TO "kb_corpus_image_descriptions_knowledge_base_id_page_id_fkey";
ALTER TABLE "kb_records_chunks" RENAME CONSTRAINT "kb_record_chunks_knowledge_base_id_record_id_fkey" TO "kb_records_chunks_knowledge_base_id_record_id_fkey";
ALTER TABLE "kb_records_uploads" RENAME CONSTRAINT "kb_uploads_knowledge_base_id_fkey" TO "kb_records_uploads_knowledge_base_id_fkey";
ALTER TABLE "kb_records_import_jobs" RENAME CONSTRAINT "kb_import_jobs_knowledge_base_id_fkey" TO "kb_records_import_jobs_knowledge_base_id_fkey";
ALTER TABLE "kb_records_mappings" RENAME CONSTRAINT "kb_record_mappings_knowledge_base_id_fkey" TO "kb_records_mappings_knowledge_base_id_fkey";

-- Rename indexes not owned by primary-key constraints
ALTER INDEX "kb_glossary_entries_knowledge_base_id_target_locale_idx" RENAME TO "kb_corpus_glossary_entries_knowledge_base_id_target_locale_idx";
ALTER INDEX "kb_pages_knowledge_base_id_locale_idx" RENAME TO "kb_corpus_pages_knowledge_base_id_locale_idx";
ALTER INDEX "kb_parents_knowledge_base_id_page_id_parent_index_key" RENAME TO "kb_corpus_parents_knowledge_base_id_page_id_parent_index_key";
ALTER INDEX "kb_children_knowledge_base_id_parent_id_child_index_key" RENAME TO "kb_corpus_children_knowledge_base_id_parent_id_child_index_key";
ALTER INDEX "kb_record_chunks_knowledge_base_id_record_id_chunk_index_key" RENAME TO "kb_records_chunks_knowledge_base_id_record_id_chunk_index_key";
ALTER INDEX "kb_uploads_knowledge_base_id_created_at_idx" RENAME TO "kb_records_uploads_knowledge_base_id_created_at_idx";
ALTER INDEX "kb_import_jobs_knowledge_base_id_created_at_idx" RENAME TO "kb_records_import_jobs_knowledge_base_id_created_at_idx";
ALTER INDEX "kb_import_jobs_knowledge_base_id_status_idx" RENAME TO "kb_records_import_jobs_knowledge_base_id_status_idx";
ALTER INDEX "kb_import_jobs_status_created_at_idx" RENAME TO "kb_records_import_jobs_status_created_at_idx";
