import { cn } from "cn";
import type { MDXComponents } from "mdx/types";
import {
  type ComponentPropsWithoutRef,
  isValidElement,
  type ReactNode,
} from "react";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";

function flattenChildren(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(flattenChildren).join("");
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return flattenChildren(node.props.children);
  }
  return "";
}

function languageLabel(language: string): string {
  if (language === "jsonl") return "JSONL";
  if (language === "json") return "JSON";
  if (language === "markdown") return "Markdown";
  return language;
}

function MdxPre({ children }: ComponentPropsWithoutRef<"pre">) {
  let className = "";
  let raw = "";

  if (isValidElement<{ className?: string; children?: ReactNode }>(children)) {
    className = children.props.className ?? "";
    raw = flattenChildren(children.props.children);
  } else {
    raw = flattenChildren(children);
  }

  const language = /(?:^|\s)language-([\w-]+)/.exec(className)?.[1] ?? "";
  const code = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
  const highlighted = useHighlightedCode(code, language || "text");
  let lineKey = 0;
  const lines = highlighted.map((line) => ({
    key: `mdx-code-line-${lineKey++}`,
    content: line,
  }));

  return (
    <CodeBlock className="my-4">
      <CodeBlockHeader>
        <CodeBlockTitle>
          {language ? languageLabel(language) : "Code"}
        </CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={code} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent>
        {lines.map(({ key, content }) => (
          <CodeBlockLine key={key}>{content}</CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  );
}

export const mdxComponents: MDXComponents = {
  h1: ({ className, ...props }: ComponentPropsWithoutRef<"h1">) => (
    <h1
      className={cn(
        "mt-0 mb-3 font-heading font-semibold text-2xl text-foreground tracking-tight",
        className,
      )}
      {...props}
    />
  ),
  h2: ({ className, ...props }: ComponentPropsWithoutRef<"h2">) => (
    <h2
      className={cn(
        "mt-6 mb-2 font-heading font-semibold text-foreground text-lg tracking-tight first:mt-0",
        className,
      )}
      {...props}
    />
  ),
  h3: ({ className, ...props }: ComponentPropsWithoutRef<"h3">) => (
    <h3
      className={cn(
        "mt-5 mb-1.5 font-medium text-base text-foreground",
        className,
      )}
      {...props}
    />
  ),
  h4: ({ className, ...props }: ComponentPropsWithoutRef<"h4">) => (
    <h4
      className={cn("mt-4 mb-1 font-medium text-foreground text-sm", className)}
      {...props}
    />
  ),
  p: ({ className, ...props }: ComponentPropsWithoutRef<"p">) => (
    <p
      className={cn("my-2 text-foreground text-sm leading-relaxed", className)}
      {...props}
    />
  ),
  ul: ({ className, ...props }: ComponentPropsWithoutRef<"ul">) => (
    <ul
      className={cn(
        "my-2.5 flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed",
        className,
      )}
      {...props}
    />
  ),
  ol: ({ className, ...props }: ComponentPropsWithoutRef<"ol">) => (
    <ol
      className={cn(
        "my-2.5 flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed",
        className,
      )}
      {...props}
    />
  ),
  li: ({ className, ...props }: ComponentPropsWithoutRef<"li">) => (
    <li className={cn("pl-1", className)} {...props} />
  ),
  strong: ({ className, ...props }: ComponentPropsWithoutRef<"strong">) => (
    <strong
      className={cn("font-semibold text-foreground", className)}
      {...props}
    />
  ),
  em: ({ className, ...props }: ComponentPropsWithoutRef<"em">) => (
    <em className={cn("italic", className)} {...props} />
  ),
  a: ({ className, ...props }: ComponentPropsWithoutRef<"a">) => (
    <a
      className={cn(
        "font-medium text-link underline decoration-link/40 underline-offset-4 hover:decoration-link",
        className,
      )}
      {...props}
    />
  ),
  hr: ({ className, ...props }: ComponentPropsWithoutRef<"hr">) => (
    <hr className={cn("my-5 border-border", className)} {...props} />
  ),
  blockquote: ({
    className,
    ...props
  }: ComponentPropsWithoutRef<"blockquote">) => (
    <blockquote
      className={cn(
        "my-3 border-border border-l-2 pl-3 text-muted-foreground text-sm italic",
        className,
      )}
      {...props}
    />
  ),
  pre: MdxPre,
  code: ({ className, ...props }: ComponentPropsWithoutRef<"code">) => {
    const isBlock = /(?:^|\s)language-/.test(className ?? "");
    return (
      <code
        className={cn(
          !isBlock &&
            "rounded-md bg-muted px-1.5 py-0.5 font-mono text-foreground text-xs",
          className,
        )}
        {...props}
      />
    );
  },
  table: ({ className, ...props }: ComponentPropsWithoutRef<"table">) => (
    <div className="my-4 overflow-x-auto rounded-xl border border-border">
      <table className={cn("w-full text-left text-sm", className)} {...props} />
    </div>
  ),
  thead: ({ className, ...props }: ComponentPropsWithoutRef<"thead">) => (
    <thead
      className={cn("bg-muted/30 text-muted-foreground text-xs", className)}
      {...props}
    />
  ),
  tbody: ({ className, ...props }: ComponentPropsWithoutRef<"tbody">) => (
    <tbody className={className} {...props} />
  ),
  tr: ({ className, ...props }: ComponentPropsWithoutRef<"tr">) => (
    <tr
      className={cn(
        "border-border border-b align-top last:border-0",
        className,
      )}
      {...props}
    />
  ),
  th: ({ className, ...props }: ComponentPropsWithoutRef<"th">) => (
    <th
      scope="col"
      className={cn("px-4 py-2.5 font-medium", className)}
      {...props}
    />
  ),
  td: ({ className, ...props }: ComponentPropsWithoutRef<"td">) => (
    <td className={cn("px-4 py-2.5", className)} {...props} />
  ),
};
