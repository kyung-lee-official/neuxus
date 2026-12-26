import { useParams } from "react-router-dom";
import { RecordUploadPanel } from "@/neuxus/components/record-upload-panel";

export function KnowledgeBaseUploadPage() {
  const { kbId } = useParams<{ kbId: string }>();

  if (!kbId) {
    throw new Error("Missing knowledge base id");
  }

  return <RecordUploadPanel knowledgeBaseId={kbId} />;
}
