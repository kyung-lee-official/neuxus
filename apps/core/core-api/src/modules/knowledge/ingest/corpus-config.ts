import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseGlossary, parseGlossaryEntries } from "../glossary/entry.ts";

function mapping(
  value: unknown,
  keys: string[],
  field: string,
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${field} must be a mapping`);
  }
  for (const key of Object.keys(value)) {
    if (!keys.includes(key)) throw new Error(`Unknown field ${field}.${key}`);
  }
  return value as Record<string, unknown>;
}

function canonicalLocale(value: unknown, field: string): string {
  if (typeof value === "string") {
    try {
      const [locale] = Intl.getCanonicalLocales(value.trim());
      if (locale) return locale;
    } catch {
      // Report the config field below.
    }
  }
  throw new Error(`${field} must be a valid locale tag`);
}

export function parseCorpusConfig(source: string) {
  const config = mapping(
    Bun.YAML.parse(source),
    ["version", "defaultPageLocale", "pageLocales", "glossary"],
    "corpus.yaml",
  );
  if (config.version !== 1) throw new Error("corpus.yaml requires version: 1");
  const defaultPageLocale = canonicalLocale(
    config.defaultPageLocale,
    "defaultPageLocale",
  );
  const rules = config.pageLocales === undefined ? [] : config.pageLocales;
  if (!Array.isArray(rules)) throw new Error("pageLocales must be an array");
  const pageLocales = rules.map((value, index) => {
    const field = `pageLocales[${index}]`;
    const rule = mapping(value, ["locale", "paths"], field);
    const locale = canonicalLocale(rule.locale, `${field}.locale`);
    if (!Array.isArray(rule.paths) || rule.paths.length === 0) {
      throw new Error(`${field}.paths must be a non-empty array`);
    }
    const paths = rule.paths.map((path: unknown) => {
      if (
        typeof path !== "string" ||
        /[\\:]/u.test(path) ||
        path.includes("\0") ||
        path
          .split("/")
          .some((segment) => !segment || segment === "." || segment === "..") ||
        path.startsWith("!") ||
        path !== path.trim()
      ) {
        throw new Error(
          `${field}.paths must contain corpus-relative paths or globs using /`,
        );
      }
      return new Bun.Glob(path);
    });
    return { locale, paths };
  });
  const glossary =
    config.glossary === undefined
      ? []
      : parseGlossaryEntries(config.glossary, "glossary");
  return { defaultPageLocale, pageLocales, glossary };
}

export function pageLocaleByPath(
  config: ReturnType<typeof parseCorpusConfig>,
  path: string,
): string {
  let matchedLocale: string | undefined;
  for (const rule of config.pageLocales) {
    if (!rule.paths.some((glob) => glob.match(path))) continue;
    if (matchedLocale && matchedLocale !== rule.locale) {
      throw new Error(
        `Conflicting locales for ${path}: ${matchedLocale} and ${rule.locale}`,
      );
    }
    matchedLocale = rule.locale;
  }
  return matchedLocale ?? config.defaultPageLocale;
}

async function readOptionalFile(
  checkoutDir: string,
  name: string,
): Promise<string | undefined> {
  try {
    return await readFile(join(checkoutDir, name), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return undefined;
    throw error;
  }
}

export async function readCorpusConfig(checkoutDir: string) {
  const [corpus, legacyGlossary] = await Promise.all([
    readOptionalFile(checkoutDir, "corpus.yaml"),
    readOptionalFile(checkoutDir, "glossary.yaml"),
  ]);
  if (corpus !== undefined && legacyGlossary !== undefined) {
    throw new Error(
      "Both corpus.yaml and glossary.yaml exist. Move entries into corpus.yaml's glossary and remove glossary.yaml.",
    );
  }
  if (corpus !== undefined) return parseCorpusConfig(corpus);
  return {
    defaultPageLocale: "en-US",
    pageLocales: [],
    glossary: legacyGlossary === undefined ? [] : parseGlossary(legacyGlossary),
  };
}
