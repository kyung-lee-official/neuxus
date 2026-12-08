import { useState } from "react";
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
import { useNeuxusAuthStore } from "@/neuxus/lib/auth-store";

export function NeuxusAuthPanel({ error }: { error?: string }) {
  const setToken = useNeuxusAuthStore((s) => s.setToken);
  const [value, setValue] = useState("");

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">NEUXUS sign in</CardTitle>
        <CardDescription>
          Enter the neuxus service token from{" "}
          <code className="font-mono text-xs">NEUXUS_SERVICE_TOKEN</code> in{" "}
          <code className="font-mono text-xs">apps/core/core-api/.env</code>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="mb-3 text-destructive text-sm">{error}</p>
        ) : null}
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const next = value.trim();
            if (!next) return;
            setToken(next);
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="neuxus-token">Service token</Label>
            <Input
              id="neuxus-token"
              type="password"
              value={value}
              placeholder="service token"
              autoComplete="off"
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
          <Button type="submit" className="self-start" disabled={!value.trim()}>
            Enter neuxus
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
