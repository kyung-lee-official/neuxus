import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  JsonConversionPanel,
  type JsonFormat,
  type JsonMapping,
} from "./json-conversion-panel";

type ImportPreset = {
  id: string;
  label: string;
  format: JsonFormat;
  source: string;
  mapping: JsonMapping;
};

const PRODUCT_PRESET: ImportPreset = {
  id: "products",
  label: "Product catalog (JSON)",
  format: "json",
  source: `{
  "exportedAt": "2026-12-25",
  "products": [
    {
      "sku": "X1",
      "name": "CHITUBOX X1",
      "category": "Resin printer",
      "description": "A compact 8K resin 3D printer for everyday prototyping and dental models.",
      "specs": {
        "buildVolume": "218 x 123 x 235 mm",
        "layerHeight": "0.01-0.2 mm",
        "lightSource": "COB UV"
      },
      "compatibility": ["CHITUBOX Pro", "CHITUBOX Basic"]
    },
    {
      "sku": "X2",
      "name": "CHITUBOX X2",
      "category": "Resin printer",
      "description": "A larger 12K resin 3D printer for batch production and detailed parts.",
      "specs": {
        "buildVolume": "300 x 170 x 300 mm",
        "layerHeight": "0.01-0.2 mm",
        "lightSource": "COB UV"
      },
      "compatibility": ["CHITUBOX Pro"]
    }
  ]
}`,
  mapping: {
    recordPath: "products",
    idPath: "sku",
    titlePath: "name",
    tagsPath: "category",
    localePath: "",
    sections: [
      { id: 1, heading: "Description", path: "description" },
      { id: 2, heading: "Specifications", path: "specs" },
      { id: 3, heading: "Compatibility", path: "compatibility" },
    ],
  },
};

const FAQ_PRESET: ImportPreset = {
  id: "faq",
  label: "Support FAQ (JSONL)",
  format: "jsonl",
  source: `{"id":"faq-1","question":"How do I calibrate resin exposure?","answer":"Run an exposure test print and choose the setting with the sharpest details and strongest supports.","tags":["resin","calibration"]}
{"id":"faq-2","question":"Why is my print peeling from the build plate?","answer":"Increase bottom exposure time, level the build plate, and check that the bottom layer count is high enough.","tags":["troubleshooting","adhesion"]}`,
  mapping: {
    recordPath: "",
    idPath: "id",
    titlePath: "question",
    tagsPath: "tags",
    localePath: "",
    sections: [{ id: 1, heading: "Answer", path: "answer" }],
  },
};

const ORDERS_PRESET: ImportPreset = {
  id: "orders",
  label: "Nested order (JSON fallback)",
  format: "json",
  source: `{
  "orderId": "SO-2048",
  "customer": {
    "name": "Acme Dental",
    "country": "KR",
    "address": {
      "city": "Seoul",
      "postalCode": "04524"
    }
  },
  "shipping": {
    "method": "Express",
    "eta": "2 business days"
  },
  "items": [
    { "sku": "RES-GRAY", "quantity": 3 },
    { "sku": "FILM-A4", "quantity": 10 }
  ],
  "notes": "Deliver before Friday."
}`,
  mapping: {
    recordPath: "",
    idPath: "orderId",
    titlePath: "orderId",
    tagsPath: "",
    localePath: "",
    sections: [],
  },
};

const PRESETS = [PRODUCT_PRESET, FAQ_PRESET, ORDERS_PRESET] as const;

export function JsonRecordsPanel() {
  const [format, setFormat] = useState<JsonFormat>(PRODUCT_PRESET.format);
  const [source, setSource] = useState(PRODUCT_PRESET.source);
  const [mapping, setMapping] = useState<JsonMapping>(PRODUCT_PRESET.mapping);

  function applyPreset(preset: ImportPreset) {
    setFormat(preset.format);
    setSource(preset.source);
    setMapping(preset.mapping);
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle className="text-2xl">Convert JSON to Markdown</CardTitle>
            <CardDescription>
              Learn how arbitrary JSON and JSONL data becomes readable Markdown
              for retrieval. Start with a sample or your own data, choose how
              records and fields map in step 2, then inspect the generated
              Markdown and rendered preview in step 3. Everything runs in your
              browser; nothing is uploaded.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground text-sm">
            Start with a sample:
          </span>
          {PRESETS.map((preset) => (
            <Button
              key={preset.id}
              type="button"
              variant={
                source === preset.source && format === preset.format
                  ? "secondary"
                  : "outline"
              }
              size="sm"
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </Button>
          ))}
        </CardContent>
      </Card>

      <JsonConversionPanel
        idPrefix="json-demo"
        format={format}
        source={source}
        mapping={mapping}
        onMappingChange={setMapping}
        onFormatChange={setFormat}
        onSourceChange={setSource}
      />
    </div>
  );
}
