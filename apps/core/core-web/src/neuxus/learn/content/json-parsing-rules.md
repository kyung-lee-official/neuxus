## Input formats

### JSON

- A root array yields one record per item when `recordPath` is empty.
- A root object yields one record when `recordPath` is empty.
- `recordPath` selects the records from the root document. If it resolves to an array, each item is one record. If it resolves to an object, that object is one record.
- If `recordPath` is set and resolves to nothing, the preview reports an error instead of rendering an empty record.

### JSON Lines

- Every non-empty line is parsed as one record.
- Blank lines are skipped.
- `recordPath` is ignored for JSONL input.
- Invalid lines fail with the line number in the error message.

## Field paths

- Use dots for nested fields: `specs.buildVolume`.
- Use bracket indices for array elements: `items[0].sku`.
- A leading `$` is optional: `$.products` is equivalent to `products`.
- Relative field paths are read from each selected record.

## Record metadata

| Path | Rule |
| --- | --- |
| `idPath` | Renders `ID: ...` when present. The record identity falls back to `record-1`, `record-2`, and so on. |
| `titlePath` | Renders the Markdown H1. Falls back to the ID value, then to `Record N`. |
| `tagsPath` | Accepts an array or a single value. Renders `Tags: ...` joined with commas when non-empty. |
| `localePath` | Renders `Locale: ...` when present. |

Metadata lines are omitted when their resolved value is empty.

## Explicit content sections

Each item in `sections` maps one field path to a Markdown H2 section:

```json
{
  "sections": [
    { "heading": "Description", "path": "description" },
    { "heading": "Specifications", "path": "specs" }
  ]
}
```

- A section is omitted when its path is empty, missing, or renders to empty content.
- The configured `heading` is used exactly as written.
- If the heading is empty, the path is humanized to create the heading.

## Whole-record rendering

When `sections` is empty, the complete selected record is rendered recursively. Fields already mapped to `idPath`, `titlePath`, `tagsPath`, or `localePath` at the root are skipped from the body.

### Values

- Strings are trimmed and kept as text, including Markdown syntax.
- Numbers and booleans are converted to strings.
- `null`, missing values, and empty values are omitted.
- Arrays of scalars render as bullet lines when they are the value of a section, and as comma-separated text when nested inside an object.
- Arrays of objects render as numbered items with nested fields:

```markdown
- **Item 1:**
  - **Sku:** RES-GRAY
  - **Quantity:** 3
```

### Objects and nesting

Objects render as bullet lists with bold labels:

```markdown
## Customer

- **Name:** Acme Dental
- **Address:**
  - **City:** Seoul
  - **Postal Code:** 04524
```

Nested objects create indented nested bullets and recurse to any depth.

### Key humanization

Automatically rendered keys are humanized:

- camelCase is split into words: `buildVolume` becomes `Build Volume`.
- snake_case and kebab-case separators become spaces: `light_source` becomes `Light source`.
- The first character is capitalized.

Explicit section headings are not humanized.

## Preview behavior

The mapping preview runs entirely in your browser. The generated Markdown source and rendered preview update as the source data, format, and mapping change. Nothing is uploaded from this page.
