import { cn } from "cn";
import {
  Braces,
  Database,
  FileText,
  Image as ImageIcon,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

export type KnowledgeBaseKindMeta = {
  badge: string;
  label: string;
  description: string;
  icon: LucideIcon;
};

const KIND_META: Record<string, KnowledgeBaseKindMeta> = {
  "corpus-markdown": {
    badge: "Corpus",
    label: "Corpus Markdown",
    description: "Git-backed Markdown corpus",
    icon: Database,
  },
  records: {
    badge: "JSON",
    label: "JSON / JSONL records",
    description: "Imported JSON or JSONL records",
    icon: Braces,
  },
  manual: {
    badge: "Manual",
    label: "Manual pages",
    description: "Direct-write knowledge base",
    icon: FileText,
  },
  "pdf-pages": {
    badge: "PDF",
    label: "PDF pages",
    description: "Page images with late interaction",
    icon: ImageIcon,
  },
};

export function getKnowledgeBaseKindMeta(kind: string): KnowledgeBaseKindMeta {
  return (
    KIND_META[kind] ?? {
      badge: kind || "Unknown",
      label: kind || "Unknown",
      description: "Knowledge base",
      icon: Database,
    }
  );
}

export function KnowledgeBaseKindBadge({
  kind,
  className,
}: {
  kind: string;
  className?: string;
}) {
  const meta = getKnowledgeBaseKindMeta(kind);
  const Icon = meta.icon;

  return (
    <Badge variant="outline" className={cn("gap-1.5", className)}>
      <Icon aria-hidden="true" />
      {meta.badge}
    </Badge>
  );
}
