import { useParams } from "react-router-dom";
import { KnowledgeBasePanel } from "@/neuxus/components/knowledge-base-panel";

export function KnowledgeBaseDetailPage() {
  const { kbId } = useParams<{ kbId: string }>();

  if (!kbId) {
    throw new Error("Missing knowledge base id");
  }

  return <KnowledgeBasePanel knowledgeBaseId={kbId} />;
}
