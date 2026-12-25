export type LearnGuide = {
  slug: string;
  title: string;
  summary: string;
  markdown?: string;
};

const GUIDES: readonly LearnGuide[] = [
  {
    slug: "json-to-markdown",
    title: "Convert JSON to Markdown",
    summary:
      "Map arbitrary JSON or JSONL records to readable light Markdown for retrieval.",
  },
];

/** Guides sorted alphabetically by title for the Learn index. */
export const LEARN_GUIDES = [...GUIDES].sort((a, b) =>
  a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
);

export function findLearnGuide(slug: string): LearnGuide | undefined {
  return GUIDES.find((guide) => guide.slug === slug);
}
