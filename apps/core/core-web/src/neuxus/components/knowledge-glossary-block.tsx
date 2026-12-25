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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
          <div className="overflow-hidden rounded-xl border border-border">
            <Table aria-label="Glossary entries" className="text-left">
              <TableHeader className="bg-muted/30 text-muted-foreground text-xs">
                <TableRow className="hover:bg-transparent">
                  <TableHead
                    scope="col"
                    className="px-4 py-2.5 font-medium text-muted-foreground"
                  >
                    English term
                  </TableHead>
                  <TableHead
                    scope="col"
                    className="px-4 py-2.5 font-medium text-muted-foreground"
                  >
                    When to use it
                  </TableHead>
                  <TableHead
                    scope="col"
                    className="px-4 py-2.5 font-medium text-muted-foreground"
                  >
                    Locale
                  </TableHead>
                  <TableHead
                    scope="col"
                    className="px-4 py-2.5 font-medium text-muted-foreground"
                  >
                    Preferred term
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {glossary.data.entries.map((entry) => (
                  <TableRow key={entry.id} className="align-top">
                    <TableHead
                      scope="row"
                      lang="en"
                      className="whitespace-normal px-4 py-3 align-top font-medium text-foreground"
                    >
                      {entry.sourceTerm}
                    </TableHead>
                    <TableCell
                      lang="en"
                      className="whitespace-normal px-4 py-3 leading-relaxed"
                    >
                      {entry.sourceExplanation}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {entry.targetLocale}
                    </TableCell>
                    <TableCell
                      lang={entry.targetLocale}
                      className="whitespace-normal px-4 py-3 leading-relaxed"
                    >
                      {entry.targetTerm}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
