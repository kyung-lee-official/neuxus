"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
        <CardTitle>Glossary</CardTitle>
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
          <p className="text-muted-foreground text-sm">Loading glossary…</p>
        ) : glossary.isError ? (
          <p role="alert" className="text-destructive text-sm">
            Could not load glossary: {glossary.error.message}
          </p>
        ) : glossary.data.entries.length === 0 ? (
          <p className="text-muted-foreground text-sm">No glossary entries.</p>
        ) : (
          <div className="overflow-x-auto">
            <table
              aria-label="Glossary entries"
              className="w-full text-left text-sm"
            >
              <thead>
                <tr className="border-b">
                  <th scope="col" className="p-2">
                    English term
                  </th>
                  <th scope="col" className="p-2">
                    When to use it
                  </th>
                  <th scope="col" className="p-2">
                    Locale
                  </th>
                  <th scope="col" className="p-2">
                    Preferred term
                  </th>
                </tr>
              </thead>
              <tbody>
                {glossary.data.entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="border-b align-top last:border-0"
                  >
                    <th scope="row" lang="en" className="p-2 font-medium">
                      {entry.sourceTerm}
                    </th>
                    <td lang="en" className="p-2">
                      {entry.sourceExplanation}
                    </td>
                    <td className="p-2">{entry.targetLocale}</td>
                    <td lang={entry.targetLocale} className="p-2">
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
