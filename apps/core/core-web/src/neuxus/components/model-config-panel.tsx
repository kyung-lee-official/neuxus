import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErrorState, LoadingState } from "@/components/ui/state-panel";
import {
  ApiError,
  getProviderConnections,
  getProviders,
  getTaskModelMap,
  type ModelCapability,
  type ModelInfo,
  type ProviderConnection,
  type ProviderInfo,
  putTaskModelMap,
  type TaskId,
  type TaskLinks,
  UserQueryKey,
} from "@/neuxus/lib/api";
import { useNeuxusToken } from "./neuxus-shell";

type Scenario = TaskId;

const NO_MODEL = "__none__";

const TASK_IDS: readonly TaskId[] = [
  "embedding",
  "text-synthesis",
  "md-image-captioning",
];

const SCENARIO_META: Record<
  Scenario,
  {
    title: string;
    description: string;
    requiredCapabilities: ModelCapability[];
  }
> = {
  embedding: {
    title: "Embedding",
    description:
      "Vector model that turns knowledge-base children and user questions into vectors for cosine search.",
    requiredCapabilities: ["embedding"],
  },
  "text-synthesis": {
    title: "Text synthesis",
    description:
      "Model that answers Ask queries from retrieved knowledge-base parents and chat history.",
    requiredCapabilities: ["text"],
  },
  "md-image-captioning": {
    title: "Markdown image captioning",
    description:
      "Model that generates one-sentence descriptions for `![…](…)` images in ingested pages.",
    requiredCapabilities: ["text", "vision"],
  },
};

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

/** Required connection fields per provider id (mirrors the server's provider schema). */
function isConfigured(
  conn: ProviderConnection | null | undefined,
  providerId: string,
): boolean {
  if (!conn) return false;
  const fields = providerId === "ollama" ? ["baseUrl", "port"] : ["apiKey"];
  return fields.every((field) => {
    const value = conn[field];
    return value !== null && value !== undefined && value !== "";
  });
}

type ConfiguredModel = {
  model: ModelInfo;
  provider: ProviderInfo;
};

export function ModelConfigPanel() {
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
  const tasks = tasksQuery.data?.tasks;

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

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Models</CardTitle>
          <CardDescription>
            Pick a configured model for each business task. Configure
            connections (API keys, base URLs) on the{" "}
            <Link
              className="font-medium text-link underline decoration-link/40 underline-offset-4 hover:decoration-link"
              to="/neuxus/server-settings/providers"
            >
              Providers
            </Link>{" "}
            page first — only fully-configured models appear in each dropdown.
          </CardDescription>
        </CardHeader>
      </Card>

      {providersQuery.isLoading || tasksQuery.isLoading ? (
        <Card>
          <CardContent>
            <LoadingState label="Loading model tasks…" />
          </CardContent>
        </Card>
      ) : providersQuery.isError || tasksQuery.isError ? (
        <Card>
          <CardContent>
            <ErrorState
              title="Unable to load model settings"
              message={errorMessage(providersQuery.error ?? tasksQuery.error)}
              onRetry={() => {
                void providersQuery.refetch();
                void tasksQuery.refetch();
              }}
            />
          </CardContent>
        </Card>
      ) : tasks ? (
        TASK_IDS.map((scenario) => (
          <ScenarioPanel
            key={scenario}
            scenario={scenario}
            tasks={tasks}
            providers={providers}
            connections={connections}
            apiKey={token}
          />
        ))
      ) : null}
    </div>
  );
}

function ScenarioPanel({
  scenario,
  tasks,
  providers,
  connections,
  apiKey,
}: {
  scenario: Scenario;
  tasks: TaskLinks;
  providers: ProviderInfo[];
  connections: Record<string, ProviderConnection | null>;
  apiKey: string;
}) {
  const queryClient = useQueryClient();
  const meta = SCENARIO_META[scenario];
  const chosen = tasks[scenario] ?? null;

  const configured = useMemo<ConfiguredModel[]>(() => {
    const out: ConfiguredModel[] = [];
    for (const provider of providers) {
      if (!isConfigured(connections[provider.id], provider.id)) continue;
      for (const model of provider.models) {
        const ok = meta.requiredCapabilities.every(
          (cap) => model.capabilities[cap] === true,
        );
        if (ok) out.push({ model, provider });
      }
    }
    return out;
  }, [providers, connections, meta.requiredCapabilities]);

  const updateMutation = useMutation({
    mutationFn: (next: string | null) =>
      putTaskModelMap({ apiKey, tasks: { [scenario]: next } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.TaskModelMap,
      });
    },
  });

  const chosenModel = configured.find((c) => c.model.identifier === chosen);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{meta.title}</CardTitle>
        <CardDescription>{meta.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`model-${scenario}`}>Model</Label>
          <Select
            value={chosen ?? NO_MODEL}
            disabled={updateMutation.isPending}
            onValueChange={(value) =>
              updateMutation.mutate(value === NO_MODEL ? null : value)
            }
          >
            <SelectTrigger id={`model-${scenario}`} className="w-full">
              <SelectValue placeholder="Select a configured model" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_MODEL}>No model selected</SelectItem>
              {configured.map(({ model, provider }) => (
                <SelectItem key={model.identifier} value={model.identifier}>
                  {model.displayName} · {provider.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="m-0 text-muted-foreground text-xs">
            {configured.length === 0
              ? "No fully-configured models for this task yet. Visit Providers to set one up."
              : `${configured.length} configured model${configured.length === 1 ? "" : "s"} available.`}
          </p>
        </div>

        {updateMutation.isError ? (
          <p role="alert" className="m-0 text-destructive text-sm">
            {errorMessage(updateMutation.error)}
          </p>
        ) : null}
        {updateMutation.isSuccess ? (
          <p role="status" className="m-0 text-ok text-sm">
            Model selection saved.
          </p>
        ) : null}

        {chosenModel ? (
          <Link
            className="self-start rounded-sm font-medium text-link text-sm underline decoration-link/40 underline-offset-4 hover:decoration-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            to={`/neuxus/server-settings/providers/${chosenModel.provider.id}`}
          >
            Test this model on the provider page
          </Link>
        ) : null}
      </CardContent>
    </Card>
  );
}
