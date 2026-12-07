import { useSearchParams } from "react-router-dom";
import { RetrievalPanel } from "@/neuxus/components/retrieval-panel";

export function RetrievalPage() {
  const [searchParams] = useSearchParams();
  const initialKnowledgeBaseIds = searchParams
    .getAll("kb")
    .filter((id) => id !== "");

  return <RetrievalPanel initialKnowledgeBaseIds={initialKnowledgeBaseIds} />;
}
