-- Rename the tree staleness key to reflect that it covers every chunkify input,
-- not just the page content hash.
ALTER TABLE "kb_parents" RENAME COLUMN "source_page_hash" TO "source_build_hash";
