import { expect, test } from "bun:test";
import { parseGlossary } from "./entry.ts";

test("keeps multiple senses for the same term and canonicalizes locales", () => {
  const entries = parseGlossary(`
version: 1
entries:
  - sourceTerm: support
    sourceExplanation: Structural support.
    targetLocale: zh-cn
    targetTerm: 支撑
  - sourceTerm: support
    sourceExplanation: Customer service.
    targetLocale: zh-CN
    targetTerm: 客户支持
`);
  expect(
    entries.map(({ targetLocale, targetTerm }) => [targetLocale, targetTerm]),
  ).toEqual([
    ["zh-CN", "支撑"],
    ["zh-CN", "客户支持"],
  ]);
});

test("rejects an invalid entry and accepts an explicit empty glossary", () => {
  expect(() => parseGlossary("version: 1\nentries: [{}]")).toThrow(
    "entries[0]",
  );
  expect(parseGlossary("version: 1\nentries: []")).toEqual([]);
});
