import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorState } from "@/components/ui/state-panel";
import { JsonRecordsPanel } from "@/neuxus/components/json-records-panel";
import JsonParsingRules from "@/neuxus/learn/content/json-parsing-rules.mdx";
import { findLearnGuide } from "@/neuxus/learn/guides";
import { mdxComponents } from "@/neuxus/learn/mdx-components";
import { MarkdownPreview } from "@/shared/components/markdown-preview";

type GuideView = "docs" | "demo";

export function LearnGuidePage() {
  const { slug } = useParams<{ slug: string }>();
  const [jsonView, setJsonView] = useState<GuideView>("docs");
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
        <>
          <fieldset className="m-0 flex w-fit min-w-0 items-center gap-1 rounded-xl border border-border bg-muted/30 p-1">
            <legend className="sr-only">Guide view</legend>
            <Button
              type="button"
              size="sm"
              variant={jsonView === "docs" ? "secondary" : "ghost"}
              aria-pressed={jsonView === "docs"}
              onClick={() => setJsonView("docs")}
            >
              Documentation
            </Button>
            <Button
              type="button"
              size="sm"
              variant={jsonView === "demo" ? "secondary" : "ghost"}
              aria-pressed={jsonView === "demo"}
              onClick={() => setJsonView("demo")}
            >
              Interactive demo
            </Button>
          </fieldset>

          {jsonView === "docs" ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-2xl">{guide.title}</CardTitle>
                <CardDescription>{guide.summary}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="max-w-3xl">
                  <JsonParsingRules components={mdxComponents} />
                </div>
              </CardContent>
            </Card>
          ) : (
            <JsonRecordsPanel />
          )}
        </>
      ) : guide.markdown ? (
        <Card>
          <CardContent className="max-w-3xl py-2">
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
