export type GlossaryEntry = {
  sourceTerm: string;
  sourceExplanation: string;
  targetLocale: string;
  targetTerm: string;
};

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${field} must be a non-empty string`);
  }
  return value.trim();
}

export function parseGlossary(source: string): GlossaryEntry[] {
  const document: unknown = Bun.YAML.parse(source);
  if (
    !document ||
    typeof document !== "object" ||
    !("version" in document) ||
    document.version !== 1 ||
    !("entries" in document) ||
    !Array.isArray(document.entries)
  ) {
    throw new Error("Expected version: 1 and an entries array");
  }

  return parseGlossaryEntries(document.entries, "entries");
}

export function parseGlossaryEntries(
  value: unknown,
  field: string,
): GlossaryEntry[] {
  if (!Array.isArray(value)) throw new Error(`${field} must be an array`);
  return value.map((entry, index) => {
    try {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error("Expected an entry object");
      }
      const locale = requiredString(entry.targetLocale, "targetLocale");
      const [targetLocale] = Intl.getCanonicalLocales(locale);
      return {
        sourceTerm: requiredString(entry.sourceTerm, "sourceTerm"),
        sourceExplanation: requiredString(
          entry.sourceExplanation,
          "sourceExplanation",
        ),
        targetLocale: targetLocale ?? locale,
        targetTerm: requiredString(entry.targetTerm, "targetTerm"),
      };
    } catch (error) {
      throw new Error(
        `${field}[${index}]: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  });
}
