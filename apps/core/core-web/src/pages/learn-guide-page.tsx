import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/state-panel";
import { JsonRecordsPanel } from "@/neuxus/components/json-records-panel";
import { findLearnGuide } from "@/neuxus/learn/guides";
import { MarkdownPreview } from "@/shared/components/markdown-preview";

export function LearnGuidePage() {
  const { slug } = useParams<{ slug: string }>();
  const guide = slug ? findLearnGuide(slug) : undefined;

  return (
    <div className="flex w-full flex-col gap-4">
      <Button asChild variant="ghost" size="sm" className="-ml-2 self-start">
        <Link to="/neuxus/learn">
          <ArrowLeft aria-hidden="true" />
          Learn
        </Link>
      </Button>

      {!guide ? (
        <Card>
          <CardContent>
            <ErrorState
              title="Guide not found"
              message={`No learning guide exists at "${slug ?? ""}".`}
            />
          </CardContent>
        </Card>
      ) : guide.slug === "json-to-markdown" ? (
        <JsonRecordsPanel />
      ) : guide.markdown ? (
        <Card>
          <CardContent className="py-2">
            <MarkdownPreview markdown={guide.markdown} />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent>
            <ErrorState
              title="Guide content unavailable"
              message="This guide does not have content yet."
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
