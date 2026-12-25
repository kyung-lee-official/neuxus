import { useQuery } from "@tanstack/react-query";
import { FileText, Image as ImageIcon } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import {
  ApiError,
  getKnowledgePage,
  listKnowledgeImages,
  listKnowledgePages,
  UserQueryKey,
} from "@/neuxus/lib/api";
import { formatDateTime } from "@/shared/lib/date-time";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

function InspectPre({ text }: { text: string }) {
  return (
    <pre className="wrap-break-word m-0 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-background p-3 font-mono text-foreground text-xs leading-relaxed">
      {text === "" ? "(empty)" : text}
    </pre>
  );
}

export function KnowledgePagesBlock({
  actorApiKey,
  knowledgeBaseId,
}: {
  actorApiKey: string;
  knowledgeBaseId: string;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const selectedId = searchParams.get("page");

  const listQuery = useQuery({
    queryKey: UserQueryKey.KnowledgePages(knowledgeBaseId),
    queryFn: () => listKnowledgePages(actorApiKey, knowledgeBaseId),
  });

  const pageQuery = useQuery({
    queryKey: UserQueryKey.KnowledgePage(knowledgeBaseId, selectedId ?? ""),
    queryFn: () => {
      if (!selectedId) throw new Error("No page selected");
      return getKnowledgePage(actorApiKey, knowledgeBaseId, selectedId);
    },
    enabled: Boolean(selectedId),
  });

  const imagesQuery = useQuery({
    queryKey: [...UserQueryKey.KnowledgeImages(knowledgeBaseId), selectedId],
    queryFn: () => {
      if (!selectedId) throw new Error("No page selected");
      return listKnowledgeImages(actorApiKey, knowledgeBaseId, {
        pageId: selectedId,
      });
    },
    enabled: Boolean(selectedId),
  });

  const openPage = (id: string) => {
    navigate(`${pathname}?page=${encodeURIComponent(id)}`);
  };

  const backToList = () => {
    navigate(pathname);
  };

  if (selectedId) {
    const page = pageQuery.data;
    const err = pageQuery.isError ? errorMessage(pageQuery.error) : null;
    const heading = page?.title?.trim() ? page.title : (page?.id ?? selectedId);

    return (
      <Card>
        <CardHeader>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            onClick={backToList}
          >
            Back to pages
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {pageQuery.isLoading ? <LoadingState label="Loading page…" /> : null}
          {err ? (
            <ErrorState
              title="Unable to load page"
              message={err}
              onRetry={() => void pageQuery.refetch()}
            />
          ) : null}
          {page ? (
            <>
              <CardTitle className="text-xl">{heading}</CardTitle>
              <dl className="m-0 grid gap-3 rounded-xl border border-border bg-muted/20 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="m-0 text-muted-foreground">Id</dt>
                  <dd className="m-0 break-all font-mono text-foreground text-xs">
                    {page.id}
                  </dd>
                </div>
                <div>
                  <dt className="m-0 text-muted-foreground">Content hash</dt>
                  <dd className="m-0 break-all font-mono text-foreground text-xs">
                    {page.contentHash}
                  </dd>
                </div>
                <div>
                  <dt className="m-0 text-muted-foreground">Tags</dt>
                  <dd className="m-0 text-foreground">
                    {page.tags.length === 0 ? "—" : page.tags.join(", ")}
                  </dd>
                </div>
                <div>
                  <dt className="m-0 text-muted-foreground">Updated</dt>
                  <dd className="m-0 font-mono text-foreground text-xs">
                    {formatDateTime(page.updatedAt)}
                  </dd>
                </div>
              </dl>
              <div className="flex flex-col gap-2">
                <h3 className="m-0 font-semibold text-base text-foreground tracking-tight">
                  Body
                </h3>
                <InspectPre text={page.body} />
              </div>
              <Separator />
              <div className="flex flex-col gap-3">
                <h3 className="m-0 font-semibold text-base text-foreground tracking-tight">
                  Parents ({page.parents.length})
                </h3>
                {page.parents.length === 0 ? (
                  <p className="m-0 text-muted-foreground text-sm">
                    No parent chunks.
                  </p>
                ) : (
                  page.parents.map((parent) => {
                    return (
                      <div
                        key={parent.id}
                        className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4"
                      >
                        <p className="m-0 font-mono text-muted-foreground text-xs">
                          Parent {parent.parentIndex}
                        </p>
                        <InspectPre text={parent.text} />
                        <div className="flex flex-col gap-2 border-border border-l pl-3">
                          {parent.children.length === 0 ? (
                            <p className="m-0 text-muted-foreground text-sm">
                              No children.
                            </p>
                          ) : (
                            parent.children.map((child) => {
                              return (
                                <div
                                  key={child.id}
                                  className="flex flex-col gap-1.5"
                                >
                                  <p className="m-0 font-mono text-muted-foreground text-xs">
                                    Child {child.childIndex}
                                    {" · "}
                                    {child.embedded
                                      ? "embedded"
                                      : "not embedded"}
                                    {child.embeddingModel
                                      ? ` · ${child.embeddingModel}`
                                      : ""}
                                    {child.embeddedAt
                                      ? ` · ${formatDateTime(child.embeddedAt)}`
                                      : ""}
                                  </p>
                                  <InspectPre text={child.text} />
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <Separator />
              <div className="flex flex-col gap-3">
                <h3 className="m-0 font-semibold text-base text-foreground tracking-tight">
                  Images ({imagesQuery.data?.images.length ?? 0})
                </h3>
                {imagesQuery.isLoading ? (
                  <LoadingState label="Loading images…" />
                ) : null}
                {imagesQuery.isError ? (
                  <ErrorState
                    title="Unable to load images"
                    message={errorMessage(imagesQuery.error)}
                    onRetry={() => void imagesQuery.refetch()}
                  />
                ) : null}
                {imagesQuery.data && imagesQuery.data.images.length === 0 ? (
                  <EmptyState
                    icon={ImageIcon}
                    title="No images"
                    description="This page has no image descriptions."
                    className="py-8"
                  />
                ) : null}
                {imagesQuery.data?.images.map((image) => {
                  return (
                    <div
                      key={image.imagePath}
                      className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-all font-mono text-foreground text-xs">
                          {image.imagePath}
                        </span>
                        <Badge variant="outline" className="font-mono">
                          {image.policy}
                        </Badge>
                      </div>
                      {image.description ? (
                        <p className="m-0 line-clamp-2 text-foreground text-sm">
                          {image.description}
                        </p>
                      ) : (
                        <p className="m-0 text-muted-foreground text-sm">
                          No description.
                        </p>
                      )}
                      <span className="text-muted-foreground text-xs">
                        {image.embedded
                          ? `Embedded · ${image.embeddingModel ?? "?"} · ${formatDateTime(image.embeddedAt)}`
                          : "Not embedded"}
                        {image.captionModel ? ` · ${image.captionModel}` : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  const err = listQuery.isError ? errorMessage(listQuery.error) : null;
  const pages = listQuery.data?.pages ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Pages</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {listQuery.isLoading ? <LoadingState label="Loading pages…" /> : null}
        {err ? (
          <ErrorState
            title="Unable to load pages"
            message={err}
            onRetry={() => void listQuery.refetch()}
          />
        ) : null}
        {!listQuery.isLoading && !err && pages.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No pages yet"
            description="Run Ingest on the corpus repo to load pages."
          />
        ) : null}
        {pages.length > 0 ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {pages.map((page) => {
              const label = page.title.trim() === "" ? page.id : page.title;
              return (
                <li key={page.id} className="m-0">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto w-full flex-col items-start gap-1 whitespace-normal rounded-xl px-4 py-3 text-left transition-colors hover:bg-muted/40 motion-reduce:transition-none"
                    onClick={() => openPage(page.id)}
                  >
                    <span className="break-words font-medium text-foreground text-sm">
                      {label}
                    </span>
                    <span className="break-all font-mono text-muted-foreground text-xs">
                      {page.id}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {formatDateTime(page.updatedAt)} · {page.parentCount}{" "}
                      parents · {page.childCount} children
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}
