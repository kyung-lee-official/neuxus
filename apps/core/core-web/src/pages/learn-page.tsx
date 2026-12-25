import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LEARN_GUIDES } from "@/neuxus/learn/guides";

export function LearnPage() {
  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Learn</CardTitle>
          <CardDescription>
            Short guides and references for operating neuxus.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {LEARN_GUIDES.map((guide) => (
              <li key={guide.slug} className="m-0">
                <Link
                  to={`/neuxus/learn/${guide.slug}`}
                  className="group flex h-full flex-col gap-1.5 rounded-lg border border-border bg-background p-3 no-underline transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="m-0 font-medium text-foreground text-sm group-hover:text-primary">
                      {guide.title}
                    </h2>
                    <ArrowRight
                      className="mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="m-0 line-clamp-2 text-muted-foreground text-xs leading-relaxed">
                    {guide.summary}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
