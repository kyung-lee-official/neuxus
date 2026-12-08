import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiBaseUrl } from "@/neuxus/lib/client";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  exchange_failed: "The account provider could not complete the sign-in.",
  invalid_id_token: "The sign-in response was rejected.",
  missing_state: "The sign-in session expired. Please try again.",
  invalid_state: "The sign-in session was invalid. Please try again.",
  state_mismatch: "The sign-in response did not match the request.",
  session_failed: "The admin session could not be created.",
};

function authErrorFromUrl(): string | null {
  const reason = new URLSearchParams(window.location.search).get("auth_error");
  if (!reason) return null;
  return AUTH_ERROR_MESSAGES[reason] ?? `Sign-in failed: ${reason}`;
}

export function NeuxusAuthPanel({ error }: { error?: string }) {
  const loginUrl = `${apiBaseUrl()}/admin/login`;
  const message = error ?? authErrorFromUrl();

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">NEUXUS admin sign in</CardTitle>
        <CardDescription>
          Sign in with your account. Only accounts on the neuxus admin allowlist
          can access this UI.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {message ? (
          <p className="mb-3 text-destructive text-sm">{message}</p>
        ) : null}
        <Button asChild className="w-full">
          <a href={loginUrl}>Sign in with account</a>
        </Button>
      </CardContent>
    </Card>
  );
}
