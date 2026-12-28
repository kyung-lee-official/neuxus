import { describe, expect, test } from "bun:test";
import { convertRecords, validateRecordMapping } from "./conversion.ts";
import {
  parseRecordsMapping,
  type RecordsMapping,
  RecordsValidationError,
} from "./mapping.ts";

const PRODUCT_MAPPING: RecordsMapping = {
  recordPath: "products",
  idPath: "sku",
  titlePath: "name",
  tagsPath: "category",
  localePath: "",
  sections: [
    { heading: "Description", path: "description" },
    { heading: "Specifications", path: "specs" },
  ],
};

describe("convertRecords", () => {
  test("converts JSON records with explicit sections", () => {
    const source = JSON.stringify({
      products: [
        {
          sku: "X1",
          name: "CHITUBOX X1",
          category: "Resin printer",
          description: "A compact 8K resin printer.",
          specs: { buildVolume: "218 x 123 x 235 mm" },
        },
        {
          sku: "X2",
          name: "CHITUBOX X2",
          category: "Resin printer",
          description: "A larger 12K resin printer.",
          specs: { buildVolume: "300 x 170 x 300 mm" },
        },
      ],
    });

    const records = convertRecords("json", source, PRODUCT_MAPPING);
    expect(records).toHaveLength(2);
    expect(records[0]).toEqual({
      id: "X1",
      title: "CHITUBOX X1",
      locale: "en-US",
      tags: ["Resin printer"],
      content:
        "# CHITUBOX X1\n\nID: X1\nTags: Resin printer\n\n## Description\n\nA compact 8K resin printer.\n\n## Specifications\n\n- **Build Volume:** 218 x 123 x 235 mm\n",
    });
  });

  test("converts JSONL records with one record per line", () => {
    const source = [
      '{"id":"faq-1","question":"How?","answer":"Like this."}',
      "",
      '{"id":"faq-2","question":"Why?","answer":"Because."}',
    ].join("\n");
    const records = convertRecords("jsonl", source, {
      recordPath: "ignored",
      idPath: "id",
      titlePath: "question",
      tagsPath: "",
      localePath: "",
      sections: [{ heading: "Answer", path: "answer" }],
    });
    expect(records.map((record) => record.id)).toEqual(["faq-1", "faq-2"]);
    expect(records[0]?.content).toBe(
      "# How?\n\nID: faq-1\n\n## Answer\n\nLike this.\n",
    );
  });

  test("renders whole record recursively when sections are empty", () => {
    const source = JSON.stringify({
      orderId: "SO-1",
      customer: { name: "Acme", country: "KR" },
      items: [{ sku: "A" }, { sku: "B" }],
    });
    const records = convertRecords("json", source, {
      recordPath: "",
      idPath: "orderId",
      titlePath: "orderId",
      tagsPath: "",
      localePath: "",
      sections: [],
    });
    expect(records).toHaveLength(1);
    expect(records[0]?.content).toContain("## Customer\n\n- **Name:** Acme");
    expect(records[0]?.content).toContain("## Items");
    expect(records[0]?.content).toContain("Item 1");
  });

  test("rejects invalid JSONL lines and duplicate ids", () => {
    expect(() =>
      convertRecords("jsonl", '{"id":"ok"}\nnot json', {
        recordPath: "",
        idPath: "id",
        titlePath: "id",
        tagsPath: "",
        localePath: "",
        sections: [],
      }),
    ).toThrow(/Line 2:/);

    expect(() =>
      convertRecords("json", JSON.stringify([{ id: "same" }, { id: "same" }]), {
        recordPath: "",
        idPath: "id",
        titlePath: "id",
        tagsPath: "",
        localePath: "",
        sections: [],
      }),
    ).toThrow(/Duplicate record id "same"/);
  });

  test("reports missing recordPath selection", () => {
    expect(() =>
      convertRecords("json", '{"products":[]}', PRODUCT_MAPPING),
    ).toThrow(/No records found at "products"/);
  });
});

describe("validateRecordMapping", () => {
  const source = JSON.stringify({
    products: [
      {
        sku: "X1",
        name: "CHITUBOX X1",
        category: "Resin printer",
        description: "A compact printer.",
        specs: { buildVolume: "218 mm" },
      },
    ],
  });

  test("accepts a mapping whose configured paths resolve", () => {
    expect(() =>
      validateRecordMapping("json", source, PRODUCT_MAPPING),
    ).not.toThrow();
  });

  test("rejects configured paths that match no value", () => {
    expect(() =>
      validateRecordMapping("json", source, {
        ...PRODUCT_MAPPING,
        titlePath: "missingTitle",
      }),
    ).toThrow(/mapping\.titlePath/);
    expect(() =>
      validateRecordMapping("json", source, {
        ...PRODUCT_MAPPING,
        sections: [{ heading: "Missing", path: "nope.field" }],
      }),
    ).toThrow(/mapping\.sections\[0\]\.path/);
  });
});

describe("parseRecordsMapping", () => {
  test("trims values and normalizes missing sections", () => {
    expect(
      parseRecordsMapping({
        recordPath: " products ",
        idPath: " sku ",
        titlePath: "name",
        tagsPath: "category",
        localePath: "",
      }),
    ).toEqual({
      recordPath: "products",
      idPath: "sku",
      titlePath: "name",
      tagsPath: "category",
      localePath: "",
      sections: [],
    });
  });

  test("rejects invalid shapes", () => {
    expect(() => parseRecordsMapping(null)).toThrow(RecordsValidationError);
    expect(() =>
      parseRecordsMapping({
        recordPath: 1,
        idPath: "",
        titlePath: "",
        tagsPath: "",
        localePath: "",
        sections: [],
      }),
    ).toThrow(/recordPath/);
    expect(() =>
      parseRecordsMapping({
        sections: "nope",
      }),
    ).toThrow(/sections/);
  });
});
