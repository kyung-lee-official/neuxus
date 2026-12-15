import { expect, test } from "bun:test";
import { pageLocaleByPath, parseCorpusConfig } from "./corpus-config.ts";

const source = `version: 1
defaultPageLocale: en-US
pageLocales:
  - locale: zh-cn
    paths: ["manuals/chinese/**/*.md", "help/setup-cn.md"]
`;

test("matches configured paths independently of the directory layout", () => {
  const config = parseCorpusConfig(source);
  expect(pageLocaleByPath(config, "manuals/chinese/install.md")).toBe("zh-CN");
  expect(pageLocaleByPath(config, "manuals/chinese/deep/install.md")).toBe(
    "zh-CN",
  );
  expect(pageLocaleByPath(config, "help/setup-cn.md")).toBe("zh-CN");
  expect(pageLocaleByPath(config, "zh-CN/unmatched.md")).toBe("en-US");
});

test("rejects conflicting locale matches and invalid path rules", () => {
  const config = parseCorpusConfig(`${source}  - locale: ko-KR
    paths: ["help/*.md"]
`);
  expect(() => pageLocaleByPath(config, "help/setup-cn.md")).toThrow(
    "Conflicting locales",
  );
  expect(() =>
    parseCorpusConfig(source.replace("help/setup-cn.md", "../outside.md")),
  ).toThrow("corpus-relative");
});
