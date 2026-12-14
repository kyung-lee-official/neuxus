/**
 * Version of the chunkify output rules: lexing, parent/child packing, heading
 * metadata, and body normalization.
 *
 * Bump it in the same change whenever the same `body` and knobs would produce
 * different chunks. `source_build_hash` includes it, so stored trees are
 * rebuilt automatically after the bump.
 */
export const CHUNKIFIER_VERSION = 1;
