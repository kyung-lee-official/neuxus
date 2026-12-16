import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ApiError, nukeDatabase } from "@/neuxus/lib/api";
import { LogSettingsBlock } from "./log-settings-block";
import { ModelConfigPanel } from "./model-config-panel";
import { useNeuxusAuth } from "./neuxus-shell";
import { RetrieveSettingsBlock } from "./retrieve-settings-block";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

export function ServerSettingsPanel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { token, signOut } = useNeuxusAuth();
  const [nukeConfirmOpen, setNukeConfirmOpen] = useState(false);

  return (
    <div className="flex w-full flex-col gap-4">
      <ModelConfigPanel />
      <RetrieveSettingsBlock actorApiKey={token} />
      <LogSettingsBlock actorApiKey={token} />
      <NukeDbBlock
        actorApiKey={token}
        confirmOpen={nukeConfirmOpen}
        onConfirmOpen={setNukeConfirmOpen}
        onNuked={() => {
          signOut();
          queryClient.clear();
          navigate("/neuxus", { replace: true });
        }}
      />
    </div>
  );
}

function NukeDbBlock({
  actorApiKey,
  confirmOpen,
  onConfirmOpen,
  onNuked,
}: {
  actorApiKey: string;
  confirmOpen: boolean;
  onConfirmOpen: (open: boolean) => void;
  onNuked: () => void;
}) {
  const nukeMutation = useMutation({
    mutationFn: () => nukeDatabase({ apiKey: actorApiKey, target: "app" }),
    onSuccess: () => {
      onConfirmOpen(false);
      onNuked();
    },
  });

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="text-destructive text-lg">Danger zone</CardTitle>
        <CardDescription>
          Hard-wipe the neuxus database. Re-run Prisma migrate and seed
          afterward.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {nukeMutation.isError ? (
          <p role="alert" className="m-0 text-destructive text-sm">
            {errorMessage(nukeMutation.error)}
          </p>
        ) : null}
        <AlertDialog open={confirmOpen} onOpenChange={onConfirmOpen}>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="self-start border-destructive text-destructive hover:bg-destructive/10"
              disabled={nukeMutation.isPending}
            >
              Nuke DB
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Nuke DB?</AlertDialogTitle>
              <AlertDialogDescription>
                Drops the entire{" "}
                <code className="font-mono text-xs">public</code> schema on{" "}
                <code className="font-mono text-xs">DATABASE_URL</code> (tables
                and extensions). Cannot be undone. Afterward run Prisma migrate
                and <code className="font-mono text-xs">bun run seed</code>.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={nukeMutation.isPending}>
                Cancel
              </AlertDialogCancel>
              <Button
                type="button"
                variant="destructive"
                disabled={nukeMutation.isPending}
                onClick={() => nukeMutation.mutate()}
              >
                {nukeMutation.isPending ? "Nuking…" : "Nuke DB"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
