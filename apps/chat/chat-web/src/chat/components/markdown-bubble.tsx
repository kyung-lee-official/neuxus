import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type MarkdownBubbleProps = {
  source: string;
  className?: string;
};

const components: Components = {
  h1: ({ children, ...props }) => (
    <h1
      className="m-0 mt-3 mb-1.5 font-semibold text-foreground text-lg"
      {...props}
    >
      {children}
    </h1>
  ),
  h2: ({ children, ...props }) => (
    <h2
      className="m-0 mt-3 mb-1.5 font-semibold text-base text-foreground"
      {...props}
    >
      {children}
    </h2>
  ),
  h3: ({ children, ...props }) => (
    <h3
      className="m-0 mt-2.5 mb-1 font-semibold text-foreground text-sm"
      {...props}
    >
      {children}
    </h3>
  ),
  h4: ({ children, ...props }) => (
    <h4
      className="m-0 mt-2 mb-1 font-semibold text-foreground text-sm"
      {...props}
    >
      {children}
    </h4>
  ),
  p: ({ children, ...props }) => (
    <p className="m-0 my-2 text-foreground text-sm leading-relaxed" {...props}>
      {children}
    </p>
  ),
  a: ({ children, ...props }) => (
    <a
      className="rounded-sm text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      rel="noopener noreferrer"
      target="_blank"
      {...props}
    >
      {children}
    </a>
  ),
  ul: ({ children, ...props }) => (
    <ul className="m-0 my-2 ml-5 list-outside list-disc" {...props}>
      {children}
    </ul>
  ),
  ol: ({ children, ...props }) => (
    <ol className="m-0 my-2 ml-5 list-outside list-decimal" {...props}>
      {children}
    </ol>
  ),
  li: ({ children, ...props }) => (
    <li className="my-0.5" {...props}>
      {children}
    </li>
  ),
  hr: (props) => <hr className="my-3 border-border" {...props} />,
  blockquote: ({ children, ...props }) => (
    <blockquote
      className="m-0 my-2 border-border border-l-2 pl-3 text-muted-foreground italic"
      {...props}
    >
      {children}
    </blockquote>
  ),
  pre: ({ children, ...props }) => (
    <pre
      className="m-0 my-2 overflow-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs leading-relaxed"
      {...props}
    >
      {children}
    </pre>
  ),
  code: ({ children, className, ...props }) => {
    const isBlock = typeof className === "string" && className.length > 0;
    if (isBlock) {
      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    }
    return (
      <code
        className="rounded bg-muted px-1 py-0.5 font-mono text-xs"
        {...props}
      >
        {children}
      </code>
    );
  },
  table: ({ children, ...props }) => (
    <div className="my-2 overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-sm" {...props}>
        {children}
      </table>
    </div>
  ),
  thead: ({ children, ...props }) => (
    <thead className="bg-muted/30" {...props}>
      {children}
    </thead>
  ),
  tbody: ({ children, ...props }) => <tbody {...props}>{children}</tbody>,
  tr: ({ children, ...props }) => (
    <tr className="border-border border-t" {...props}>
      {children}
    </tr>
  ),
  th: ({ children, ...props }) => (
    <th
      className="border-border border-r px-2.5 py-1.5 text-left font-medium last:border-r-0"
      {...props}
    >
      {children}
    </th>
  ),
  td: ({ children, ...props }) => (
    <td
      className="border-border border-r px-2.5 py-1.5 align-top last:border-r-0"
      {...props}
    >
      {children}
    </td>
  ),
};

export function MarkdownBubble({ source, className }: MarkdownBubbleProps) {
  return (
    <div
      className={[
        "break-words text-foreground text-sm leading-relaxed",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {source}
      </ReactMarkdown>
    </div>
  );
}
