import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Layers } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import {
  ApiError,
  getProviderConnection,
  getProviders,
  getTaskModelMap,
  type ModelInfo,
  type ProviderConnection,
  type ProviderInfo,
  putProviderConnection,
  UserQueryKey,
} from "@/neuxus/lib/api";
import {
  EmbeddingTester,
  ImageChatTester,
  TextChatTester,
} from "./model-testers";
import { useNeuxusToken } from "./neuxus-shell";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

/** Connection fields per provider id (mirrors the server's provider schema). */
function connectionFields(providerId: string): string[] {
  return providerId === "ollama" ? ["baseUrl", "port"] : ["apiKey"];
}

const FIELD_LABEL: Record<string, string> = {
  apiKey: "API key",
  baseUrl: "Base URL",
  port: "Port",
};

/**
 * `/neuxus/server-settings/providers/:providerId` — edit the connection for
 * the provider and list the catalog models it serves.
 */
export function ProviderModelsPanel({ providerId }: { providerId: string }) {
  const token = useNeuxusToken();
  const queryClient = useQueryClient();

  const providersQuery = useQuery({
    queryKey: UserQueryKey.ModelConfig,
    queryFn: () => getProviders(token),
  });
  const tasksQuery = useQuery({
    queryKey: UserQueryKey.TaskModelMap,
    queryFn: () => getTaskModelMap(token),
  });
  const connectionQuery = useQuery({
    queryKey: ["server-setting", "provider-connection", providerId],
    queryFn: () => getProviderConnection(token, providerId),
  });

  const providers = providersQuery.data?.providers ?? [];
  const provider = providers.find((p) => p.id === providerId);
  const models = provider?.models ?? [];
  const connection = connectionQuery.data?.connection ?? null;

  const assigned = useMemo(
    () => new Set(Object.values(tasksQuery.data?.tasks ?? {}).filter(Boolean)),
    [tasksQuery.data],
  );

  const saveMutation = useMutation({
    mutationFn: (next: ProviderConnection) =>
      putProviderConnection({
        apiKey: token,
        providerId,
        connection: next,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["server-setting", "provider-connection", providerId],
      });
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.ModelConfig,
      });
    },
  });

  if (providersQuery.isLoading) {
    return (
      <div className="flex w-full flex-col gap-4">
        <Breadcrumb providerLabel={providerId} />
        <Card>
          <CardContent>
            <LoadingState label="Loading provider…" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (providersQuery.isError) {
    return (
      <div className="flex w-full flex-col gap-4">
        <Breadcrumb providerLabel={providerId} />
        <Card>
          <CardContent>
            <ErrorState
              title="Unable to load provider"
              message={errorMessage(providersQuery.error)}
              onRetry={() => void providersQuery.refetch()}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!provider) {
    return (
      <div className="flex w-full flex-col gap-4">
        <Breadcrumb providerLabel={providerId} />
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Provider not found</CardTitle>
            <CardDescription>
              No provider with id{" "}
              <span className="font-mono">{providerId}</span> in the catalog.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link to="/neuxus/server-settings/providers">
                Back to providers
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <Breadcrumb providerLabel={provider.displayName} />

      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{provider.displayName}</CardTitle>
          <CardDescription className="font-mono text-xs">
            {provider.id}
            {provider.baseUrl ? ` · ${provider.baseUrl}` : ""}
          </CardDescription>
        </CardHeader>
      </Card>

      <ProviderConnectionCard
        provider={provider}
        connection={connection}
        busy={saveMutation.isPending}
        onSave={(next) => saveMutation.mutate(next)}
      />

      {saveMutation.isError ? (
        <ErrorState
          title="Could not save connection"
          message={errorMessage(saveMutation.error)}
        />
      ) : saveMutation.isSuccess ? (
        <p role="status" className="m-0 text-ok text-sm">
          Connection saved.
        </p>
      ) : null}

      {models.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Layers}
              title="No models catalogued"
              description="This provider does not expose any models in the catalog."
            />
          </CardContent>
        </Card>
      ) : (
        <ModelsUnderProvider
          providerId={provider.id}
          models={models}
          assigned={assigned}
          canTest={Boolean(connection)}
        />
      )}
    </div>
  );
}

function ProviderConnectionCard({
  provider,
  connection,
  busy,
  onSave,
}: {
  provider: ProviderInfo;
  connection: ProviderConnection | null;
  busy: boolean;
  onSave: (next: ProviderConnection) => void;
}) {
  const fields = connectionFields(provider.id);
  const [draft, setDraft] = useState<ProviderConnection>(connection ?? {});
  const dirty = JSON.stringify(draft) !== JSON.stringify(connection ?? {});

  useEffect(() => {
    setDraft(connection ?? {});
  }, [connection]);

  const fullyConfigured = fields.every((field) => {
    const value = draft[field];
    return value !== null && value !== undefined && value !== "";
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-baseline justify-between gap-2 text-lg">
          <span>Connection</span>
          {fullyConfigured ? (
            <Badge className="border-transparent bg-ok/15 text-ok">
              fully configured
            </Badge>
          ) : (
            <Badge className="border-transparent bg-warning/15 text-warning">
              incomplete
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          Credentials are stored server-side. Clear a field to remove its saved
          value.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-3">
          {fields.map((field) => (
            <div key={field} className="flex flex-col gap-1.5">
              <Label htmlFor={`connection-${field}`}>
                {FIELD_LABEL[field] ?? field}
              </Label>
              <Input
                id={`connection-${field}`}
                type={field === "apiKey" ? "password" : "text"}
                placeholder={
                  field === "apiKey"
                    ? "Enter API key"
                    : field === "baseUrl"
                      ? "http://localhost"
                      : "11434"
                }
                autoComplete="off"
                value={String(draft[field] ?? "")}
                disabled={busy}
                onChange={(e) => {
                  const raw = e.target.value;
                  setDraft({
                    ...draft,
                    [field]:
                      raw === "" ? null : field === "port" ? Number(raw) : raw,
                  });
                }}
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            disabled={busy || !dirty}
            onClick={() => onSave(draft)}
          >
            {busy ? "Saving…" : "Save connection"}
          </Button>
          {dirty ? (
            <span role="status" className="text-muted-foreground text-xs">
              Unsaved changes
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function ModelsUnderProvider({
  providerId,
  models,
  assigned,
  canTest,
}: {
  providerId: string;
  models: ModelInfo[];
  assigned: Set<string | null>;
  canTest: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Models</CardTitle>
        <CardDescription>
          {canTest
            ? "Run a quick request against any model to confirm the connection works."
            : "Save a connection above to enable model tests."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {models.map((model) => (
            <ModelRow
              key={model.identifier}
              providerId={providerId}
              model={model}
              inUse={assigned.has(model.identifier)}
              canTest={canTest}
            />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

const CAPABILITY_LABEL = {
  embedding: "Embedding",
  text: "Text",
  vision: "Vision",
} as const;

function ModelRow({
  providerId,
  model,
  inUse,
  canTest,
}: {
  providerId: string;
  model: ModelInfo;
  inUse: boolean;
  canTest: boolean;
}) {
  const token = useNeuxusToken();

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="m-0 font-display text-foreground text-sm">
            {model.displayName}
          </p>
          <p className="m-0 break-all font-mono text-muted-foreground text-xs">
            {model.identifier}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {Object.keys(model.capabilities).map((cap) => (
            <Badge key={cap} variant="outline" className="font-mono">
              {CAPABILITY_LABEL[cap as keyof typeof CAPABILITY_LABEL] ?? cap}
            </Badge>
          ))}
          {inUse ? <Badge variant="secondary">in use</Badge> : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {model.capabilities.embedding ? (
          <EmbeddingTester
            apiKey={token}
            providerId={providerId}
            modelId={model.modelId}
            disabled={!canTest}
          />
        ) : null}
        {model.capabilities.text ? (
          <TextChatTester
            apiKey={token}
            providerId={providerId}
            modelId={model.modelId}
            disabled={!canTest}
          />
        ) : null}
        {model.capabilities.vision ? (
          <ImageChatTester
            apiKey={token}
            providerId={providerId}
            modelId={model.modelId}
            disabled={!canTest}
          />
        ) : null}
      </div>
    </li>
  );
}

function Breadcrumb({ providerLabel }: { providerLabel: string }) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-1 text-muted-foreground text-sm"
    >
      <Link
        to="/neuxus/server-settings/providers"
        className="rounded-sm font-medium text-link underline decoration-link/40 underline-offset-4 hover:decoration-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Providers
      </Link>
      <ChevronRight className="size-3.5" aria-hidden="true" />
      <span className="text-foreground" aria-current="page">
        {providerLabel}
      </span>
    </nav>
  );
}
