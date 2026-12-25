import { type ReactNode } from "react";
import { Separator } from "@/components/ui/separator";

function renderInline(text: string): ReactNode[] {
  const parts = text
    .split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g)
    .filter((part) => part !== "");
  let inlineKey = 0;

  return parts.map((part) => {
    const key = `inline-${inlineKey++}`;
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={key} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={key}
          className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    return <span key={key}>{part}</span>;
  });
}

function keyedTextItems(items: string[]): Array<{ key: string; text: string }> {
  const seen = new Map<string, number>();
  return items.map((text) => {
    const count = seen.get(text) ?? 0;
    seen.set(text, count + 1);
    return { key: `${text}-${count}`, text };
  });
}

function isBlockStart(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed === "---" ||
    trimmed.startsWith("```") ||
    trimmed.startsWith("|") ||
    /^#{1,4}\s+/.test(trimmed) ||
    /^[-*]\s+/.test(trimmed) ||
    /^\d+\.\s+/.test(trimmed)
  );
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

type ListItemNode = {
  key: string;
  text: string;
  children: ListItemNode[];
};

function parseListNodes(
  rawLines: string[],
  startKey: number,
): { nodes: ListItemNode[]; nextKey: number } {
  const root: ListItemNode[] = [];
  const stack: Array<{ indent: number; children: ListItemNode[] }> = [
    { indent: -1, children: root },
  ];
  let nextKey = startKey;

  for (const rawLine of rawLines) {
    const match = rawLine.match(/^(\s*)(?:[-*]|\d+\.)\s+(.*)$/);
    if (!match) continue;
    const indent = (match[1] ?? "").replace(/\t/g, "  ").length;
    const node: ListItemNode = {
      key: `li-${nextKey++}`,
      text: match[2] ?? "",
      children: [],
    };

    while (
      stack.length > 1 &&
      indent <= (stack[stack.length - 1]?.indent ?? -1)
    ) {
      stack.pop();
    }
    const parent = stack[stack.length - 1];
    if (!parent) continue;
    parent.children.push(node);
    stack.push({ indent, children: node.children });
  }

  return { nodes: root, nextKey };
}

function renderListNodes(
  nodes: ListItemNode[],
  ordered: boolean,
  rootKey?: string,
): ReactNode {
  const className = ordered
    ? "my-2 flex list-decimal flex-col gap-1 pl-5 text-sm leading-relaxed"
    : "my-2 flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed";
  const items = nodes.map((node) => (
    <li key={node.key} className="pl-1">
      {renderInline(node.text)}
      {node.children.length > 0 ? renderListNodes(node.children, false) : null}
    </li>
  ));

  return ordered ? (
    <ol key={rootKey} className={className}>
      {items}
    </ol>
  ) : (
    <ul key={rootKey} className={className}>
      {items}
    </ul>
  );
}

export function MarkdownPreview({ markdown }: { markdown: string }) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const nodes: ReactNode[] = [];
  let index = 0;
  let key = 0;

  while (index < lines.length) {
    const rawLine = lines[index] ?? "";
    const line = rawLine.trim();

    if (line === "") {
      index += 1;
      continue;
    }

    if (line === "---") {
      nodes.push(<Separator key={`md-${key++}`} className="my-5" />);
      index += 1;
      continue;
    }

    if (line.startsWith("```")) {
      index += 1;
      const codeLines: string[] = [];
      while (index < lines.length) {
        const current = lines[index] ?? "";
        if (current.trim().startsWith("```")) {
          index += 1;
          break;
        }
        codeLines.push(current);
        index += 1;
      }
      nodes.push(
        <pre
          key={`md-${key++}`}
          className="m-0 overflow-x-auto rounded-lg border border-border bg-background p-3 font-mono text-xs leading-relaxed"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    if (
      rawLine.trim().startsWith("|") &&
      isTableSeparator(lines[index + 1] ?? "")
    ) {
      const header = splitTableRow(rawLine);
      const headerCells = keyedTextItems(header);
      index += 2;
      let tableRowIndex = 0;
      const rows: Array<{
        key: string;
        cells: Array<{ key: string; text: string }>;
      }> = [];
      while (index < lines.length) {
        const rowLine = lines[index] ?? "";
        if (!rowLine.trim().startsWith("|")) break;
        const cells = splitTableRow(rowLine);
        while (cells.length < header.length) cells.push("");
        rows.push({
          key: `row-${tableRowIndex++}`,
          cells: keyedTextItems(cells),
        });
        index += 1;
      }
      nodes.push(
        <div
          key={`md-${key++}`}
          className="my-4 overflow-x-auto rounded-xl border border-border"
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/30 text-muted-foreground text-xs">
              <tr className="border-border border-b">
                {headerCells.map(({ key: cellKey, text }) => (
                  <th
                    key={cellKey}
                    scope="col"
                    className="px-4 py-2.5 font-medium"
                  >
                    {renderInline(text)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.key}
                  className="border-border border-b align-top last:border-0"
                >
                  {row.cells.map(({ key: cellKey, text }) => (
                    <td key={cellKey} className="px-4 py-2.5">
                      {renderInline(text)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 1;
      const text = headingMatch[2] ?? "";
      const className =
        level === 1
          ? "mt-0 mb-3 font-heading font-semibold text-2xl text-foreground tracking-tight"
          : level === 2
            ? "mt-5 mb-2 font-heading font-semibold text-lg text-foreground tracking-tight first:mt-0"
            : level === 3
              ? "mt-4 mb-1.5 font-medium text-base text-foreground"
              : "mt-3 mb-1 font-medium text-sm text-foreground";

      if (level === 1) {
        nodes.push(
          <h1 key={`md-${key++}`} className={className}>
            {renderInline(text)}
          </h1>,
        );
      } else if (level === 2) {
        nodes.push(
          <h2 key={`md-${key++}`} className={className}>
            {renderInline(text)}
          </h2>,
        );
      } else if (level === 3) {
        nodes.push(
          <h3 key={`md-${key++}`} className={className}>
            {renderInline(text)}
          </h3>,
        );
      } else {
        nodes.push(
          <h4 key={`md-${key++}`} className={className}>
            {renderInline(text)}
          </h4>,
        );
      }
      index += 1;
      continue;
    }

    if (/^\s*(?:[-*]|\d+\.)\s+/.test(rawLine)) {
      const ordered = /^\s*\d+\.\s+/.test(rawLine);
      const listLines: string[] = [];
      while (index < lines.length) {
        const itemLine = lines[index] ?? "";
        if (itemLine.trim() === "") break;
        if (!/^\s*(?:[-*]|\d+\.)\s+/.test(itemLine)) break;
        listLines.push(itemLine);
        index += 1;
      }
      const parsedList = parseListNodes(listLines, key);
      key = parsedList.nextKey;
      nodes.push(renderListNodes(parsedList.nodes, ordered, `md-${key++}`));
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length) {
      const current = lines[index] ?? "";
      if (current.trim() === "" || isBlockStart(current)) break;
      paragraph.push(current.trim());
      index += 1;
    }
    if (paragraph.length === 0) {
      paragraph.push(line);
      index += 1;
    }
    nodes.push(
      <p
        key={`md-${key++}`}
        className="my-2 text-foreground text-sm leading-relaxed"
      >
        {keyedTextItems(paragraph).map(({ key: partKey, text }, partIndex) => (
          <span key={partKey}>
            {partIndex > 0 ? " " : ""}
            {renderInline(text)}
          </span>
        ))}
      </p>,
    );
  }

  return <div className="flex flex-col">{nodes}</div>;
}
