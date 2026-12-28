import { json } from "@codemirror/lang-json";
import { oneDark } from "@codemirror/theme-one-dark";
import CodeMirror, { EditorView } from "@uiw/react-codemirror";
import { cn } from "cn";
import { useMemo } from "react";

const editorTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "transparent",
      color: "var(--foreground)",
    },
    ".cm-gutters": {
      backgroundColor: "transparent",
      border: "none",
      color: "var(--muted-foreground)",
    },
    ".cm-activeLine": {
      backgroundColor: "color-mix(in oklch, var(--muted) 45%, transparent)",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "transparent",
      color: "var(--foreground)",
    },
    ".cm-content": {
      caretColor: "var(--foreground)",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "var(--foreground)",
    },
    "&.cm-focused": {
      outline: "none",
    },
  },
  { dark: true },
);

export function JsonCodeEditor({
  value,
  onChange,
  ariaLabel = "JSON or JSONL source",
  invalid = false,
  readOnly = false,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  invalid?: boolean;
  readOnly?: boolean;
  className?: string;
}) {
  const extensions = useMemo(() => [json(), editorTheme], []);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
        invalid && "border-destructive ring-3 ring-destructive/20",
        className,
      )}
    >
      <CodeMirror
        value={value}
        height="32rem"
        theme={oneDark}
        extensions={extensions}
        onChange={(next) => onChange(next)}
        editable={!readOnly}
        readOnly={readOnly}
        aria-label={ariaLabel}
        basicSetup={{
          lineNumbers: true,
          foldGutter: false,
          highlightActiveLine: true,
          highlightActiveLineGutter: true,
          bracketMatching: true,
          closeBrackets: true,
          autocompletion: false,
          highlightSelectionMatches: false,
        }}
      />
    </div>
  );
}
