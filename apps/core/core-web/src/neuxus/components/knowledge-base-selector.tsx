import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listKnowledgeBases, UserQueryKey } from "@/neuxus/lib/api";

const NO_KB = "__none__";

/**
 * Admin knowledge-base picker. Lists `kb_knowledge_bases`; the selected id is
 * owned by the caller and threaded into the KB-scoped panels.
 */
export function KnowledgeBaseSelector({
  actorApiKey,
  selectedId,
  onSelect,
}: {
  actorApiKey: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const query = useQuery({
    queryKey: UserQueryKey.KnowledgeBases,
    queryFn: () => listKnowledgeBases(actorApiKey),
  });
  const bases = query.data ?? [];

  return (
    <div className="flex w-full flex-col gap-1.5 sm:w-64">
      <Label htmlFor="knowledge-base">Knowledge base</Label>
      <Select
        value={selectedId ?? NO_KB}
        onValueChange={(value) => {
          if (value !== NO_KB) onSelect(value);
        }}
        disabled={query.isLoading || bases.length === 0}
      >
        <SelectTrigger id="knowledge-base" className="w-full">
          <SelectValue placeholder="Select a knowledge base" />
        </SelectTrigger>
        <SelectContent>
          {bases.length === 0 ? (
            <SelectItem value={NO_KB}>No knowledge bases</SelectItem>
          ) : null}
          {bases.map((base) => (
            <SelectItem key={base.id} value={base.id}>
              {base.name} ({base.id})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {query.isError ? (
        <span role="alert" className="text-destructive text-xs">
          Could not load knowledge bases. Try reloading the page.
        </span>
      ) : null}
    </div>
  );
}
