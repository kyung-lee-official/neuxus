import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { listKnowledgeBases, UserQueryKey } from "@/neuxus/lib/api";
import { useNeuxusToken } from "./neuxus-shell";
import { RetrievalTesterBlock } from "./retrieval-tester-block";

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** Retrieval test page: pick any knowledge bases, then run evidence retrieval. */
export function RetrievalPanel({
  initialKnowledgeBaseIds,
}: {
  initialKnowledgeBaseIds: string[];
}) {
  const token = useNeuxusToken();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [selectedIds, setSelectedIds] = useState(initialKnowledgeBaseIds);

  const basesQuery = useQuery({
    queryKey: UserQueryKey.KnowledgeBases,
    queryFn: () => listKnowledgeBases(token),
  });
  const bases = basesQuery.data ?? [];

  useEffect(() => {
    if (bases.length === 0) return;
    const known = new Set(bases.map((base) => base.id));
    setSelectedIds((current) => {
      const valid = current.filter((id) => known.has(id));
      if (valid.length > 0) {
        return sameIds(valid, current) ? current : valid;
      }
      const first = bases[0]?.id;
      return first ? [first] : current;
    });
  }, [bases]);

  useEffect(() => {
    const params = new URLSearchParams();
    for (const id of selectedIds) params.append("kb", id);
    const query = params.toString();
    navigate(query ? `${pathname}?${query}` : pathname, { replace: true });
  }, [pathname, navigate, selectedIds]);

  function toggle(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Retrieval</CardTitle>
          <CardDescription>
            Pick any knowledge bases, then test the evidence retrieval that
            backs Ask against them.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {basesQuery.isLoading ? (
            <p className="m-0 text-muted-foreground text-sm">
              Loading knowledge bases…
            </p>
          ) : basesQuery.isError ? (
            <p className="m-0 text-destructive text-sm">
              Could not load knowledge bases.
            </p>
          ) : bases.length === 0 ? (
            <p className="m-0 text-muted-foreground text-sm">
              No knowledge bases yet. Create one from the Knowledge base page.
            </p>
          ) : (
            <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
              <legend className="mb-2 p-0 text-sm">Knowledge bases</legend>
              <div className="flex flex-wrap gap-2">
                {bases.map((base) => (
                  <label
                    key={base.id}
                    htmlFor={`retrieval-kb-${base.id}`}
                    className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-sm has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5"
                  >
                    <Checkbox
                      id={`retrieval-kb-${base.id}`}
                      checked={selectedIds.includes(base.id)}
                      onCheckedChange={() => toggle(base.id)}
                    />
                    <span className="font-mono text-xs">{base.id}</span>
                    <span className="text-muted-foreground text-xs">
                      {base.name}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </CardContent>
      </Card>

      {selectedIds.length === 0 ? (
        <Card>
          <CardContent>
            <p className="m-0 text-muted-foreground text-sm">
              Select at least one knowledge base to run retrieval.
            </p>
          </CardContent>
        </Card>
      ) : (
        <RetrievalTesterBlock
          key={selectedIds.join(",")}
          actorApiKey={token}
          knowledgeBaseIds={selectedIds}
        />
      )}
    </div>
  );
}
