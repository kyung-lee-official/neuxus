import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Server } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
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
  getProviderConnections,
  getProviders,
  getTaskModelMap,
  type ProviderConnection,
  type ProviderInfo,
  UserQueryKey,
} from "@/neuxus/lib/api";
import { useNeuxusToken } from "./neuxus-shell";

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

const CAPABILITY_LABEL = {
  embedding: "Embedding",
  text: "Text",
  vision: "Vision",
} as const;

/** Required connection fields per provider id (mirrors the server's provider schema). */
function requiredFields(providerId: string): string[] {
  return providerId === "ollama" ? ["baseUrl", "port"] : ["apiKey"];
}

function isFullyConfiguredClient(
  conn: ProviderConnection | null | undefined,
  providerId: string,
): boolean {
  if (!conn) return false;
  return requiredFields(providerId).every((field) => {
    const value = conn[field];
    return value !== null && value !== undefined && value !== "";
  });
}

/**
 * `/neuxus/server-settings/providers` — list every catalog provider as a
 * navigation entry. Each row links to the provider detail page where the user
 * configures that provider's connection.
 */
export function ProviderListPanel() {
  const token = useNeuxusToken();

  const providersQuery = useQuery({
    queryKey: UserQueryKey.ModelConfig,
    queryFn: () => getProviders(token),
  });
  const tasksQuery = useQuery({
    queryKey: UserQueryKey.TaskModelMap,
    queryFn: () => getTaskModelMap(token),
  });

  const providers = providersQuery.data?.providers ?? [];
  const assigned = useMemo(
    () => new Set(Object.values(tasksQuery.data?.tasks ?? {}).filter(Boolean)),
    [tasksQuery.data],
  );

  const connectionsQuery = useQuery({
    queryKey: [
      "server-setting",
      "provider-connections",
      providers.map((p) => p.id),
    ],
    queryFn: () =>
      getProviderConnections(
        token,
        providers.map((p) => p.id),
      ),
    enabled: providers.length > 0,
  });
  const connections = connectionsQuery.data ?? {};

  const rows = useMemo(
    () => buildRows(providers, connections, assigned),
    [providers, connections, assigned],
  );

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Providers</CardTitle>
          <CardDescription>
            Each provider hosts one or more catalog models. Pick a provider to
            configure its connection — fully configured providers make their
            models selectable on the Server settings page.
          </CardDescription>
        </CardHeader>
      </Card>

      {providersQuery.isLoading ? (
        <Card>
          <CardContent>
            <LoadingState label="Loading providers…" />
          </CardContent>
        </Card>
      ) : providersQuery.isError ? (
        <Card>
          <CardContent>
            <ErrorState
              title="Unable to load providers"
              message={errorMessage(providersQuery.error)}
              onRetry={() => void providersQuery.refetch()}
            />
          </CardContent>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Server}
              title="No providers in the catalog"
              description="The server did not expose any model providers."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((row) => (
            <ProviderRow key={row.provider.id} row={row} />
          ))}
        </div>
      )}
    </div>
  );
}

type ProviderRow = {
  provider: ProviderInfo;
  modelCount: number;
  configured: boolean;
  capabilities: string[];
  anyInUse: boolean;
};

function buildRows(
  providers: ProviderInfo[],
  connections: Record<string, ProviderConnection | null>,
  assigned: Set<string | null>,
): ProviderRow[] {
  return providers.map((provider) => {
    const providerModels = provider.models;
    const configured = isFullyConfiguredClient(
      connections[provider.id],
      provider.id,
    );
    const anyInUse = providerModels.some((m) => assigned.has(m.identifier));

    const caps = new Set<string>();
    for (const m of providerModels) {
      for (const k of Object.keys(m.capabilities) as Array<
        keyof typeof CAPABILITY_LABEL
      >) {
        if (m.capabilities[k] === true) caps.add(CAPABILITY_LABEL[k]);
      }
    }
    return {
      provider,
      modelCount: providerModels.length,
      configured,
      capabilities: Array.from(caps),
      anyInUse,
    };
  });
}

function ProviderRow({ row }: { row: ProviderRow }) {
  const { provider, modelCount, configured, capabilities, anyInUse } = row;
  return (
    <Link
      to={`/neuxus/server-settings/providers/${encodeURIComponent(provider.id)}`}
      className="group block rounded-xl no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="h-full gap-2 transition-shadow group-hover:ring-link/50 motion-reduce:transition-none">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-baseline justify-between gap-2 text-lg">
            <span>{provider.displayName}</span>
            <span className="flex flex-wrap items-center gap-1.5">
              {anyInUse ? <Badge variant="secondary">in use</Badge> : null}
              {modelCount === 0 ? (
                <Badge variant="outline">no models</Badge>
              ) : configured ? (
                <Badge className="border-transparent bg-ok/15 text-ok">
                  configured · {modelCount} model
                  {modelCount === 1 ? "" : "s"}
                </Badge>
              ) : (
                <Badge className="border-transparent bg-warning/15 text-warning">
                  not configured · {modelCount} model
                  {modelCount === 1 ? "" : "s"}
                </Badge>
              )}
            </span>
          </CardTitle>
          <CardDescription className="font-mono text-xs">
            {provider.id}
            {provider.baseUrl ? ` · ${provider.baseUrl}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-3">
          <p className="m-0 text-muted-foreground text-xs">
            Capabilities:{" "}
            {capabilities.length > 0 ? capabilities.join(", ") : "—"}
          </p>
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none"
          />
        </CardContent>
      </Card>
    </Link>
  );
}
