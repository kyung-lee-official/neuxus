import { useParams } from "react-router-dom";
import { ProviderModelsPanel } from "@/neuxus/components/provider-models-panel";

export function ProviderPage() {
  const { providerId } = useParams();

  return <ProviderModelsPanel providerId={providerId ?? ""} />;
}
