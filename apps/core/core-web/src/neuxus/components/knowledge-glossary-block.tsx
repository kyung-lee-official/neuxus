"use client";

import { useQuery } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import { getKnowledgeGlossary, knowledgeGlossaryQueryKey } from "../lib/api";

export function KnowledgeGlossaryBlock({
  actorApiKey,
  knowledgeBaseId,
  writable,
}: {
  actorApiKey: string;
  knowledgeBaseId: string;
  writable: boolean;
}) {
  const glossary = useQuery({
    queryKey: knowledgeGlossaryQueryKey(knowledgeBaseId),
    queryFn: () => getKnowledgeGlossary(actorApiKey, knowledgeBaseId),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Glossary</CardTitle>
        <CardDescription>
          Preferred terminology for generated answers.
          {!writable && (
            <>
              {" "}
              To update it, edit the <code>glossary</code> in{" "}
              <code>corpus.yaml</code>, then run Pull and Ingest.
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {glossary.isPending ? (
          <LoadingState label="Loading glossary…" />
        ) : glossary.isError ? (
          <ErrorState
            title="Unable to load glossary"
            message={glossary.error.message}
            onRetry={() => void glossary.refetch()}
          />
        ) : glossary.data.entries.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No glossary entries"
            description="Add terminology to corpus.yaml and run Ingest to publish it here."
            className="py-8"
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table
              aria-label="Glossary entries"
              className="w-full text-left text-sm"
            >
              <thead className="bg-muted/30 text-muted-foreground text-xs">
                <tr className="border-border border-b">
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    English term
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    When to use it
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Locale
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Preferred term
                  </th>
                </tr>
              </thead>
              <tbody>
                {glossary.data.entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="border-border border-b align-top last:border-0"
                  >
                    <th scope="row" lang="en" className="px-4 py-3 font-medium">
                      {entry.sourceTerm}
                    </th>
                    <td lang="en" className="px-4 py-3">
                      {entry.sourceExplanation}
                    </td>
                    <td className="px-4 py-3">{entry.targetLocale}</td>
                    <td lang={entry.targetLocale} className="px-4 py-3">
                      {entry.targetTerm}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
