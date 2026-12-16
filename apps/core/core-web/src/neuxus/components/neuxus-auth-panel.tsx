import { ShieldCheck, UserX } from "lucide-react";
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

export function NeuxusAuthPanel({
  error,
  notMember = false,
  onSignOut,
}: {
  error?: string;
  notMember?: boolean;
  onSignOut?: () => void;
}) {
  const loginUrl = `${apiBaseUrl()}/admin/login`;
  const message = error ?? authErrorFromUrl();

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <div className="mb-2 grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
          {notMember ? (
            <UserX className="size-5" aria-hidden="true" />
          ) : (
            <ShieldCheck className="size-5" aria-hidden="true" />
          )}
        </div>
        <CardTitle className="text-2xl">
          {notMember ? "Not authorized" : "NEUXUS sign in"}
        </CardTitle>
        <CardDescription>
          {notMember
            ? "Your account is signed in, but it is not a neuxus member. Ask the admin or a moderator to add your account, or sign out and use another account."
            : "Sign in with your account. Only neuxus members (the admin and moderators) can access this UI."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {message ? (
          <p className="mb-3 text-destructive text-sm">{message}</p>
        ) : null}
        {notMember ? (
          <div className="flex flex-col gap-2">
            {onSignOut ? (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={onSignOut}
              >
                Sign out
              </Button>
            ) : null}
            <Button asChild className="w-full">
              <a href={loginUrl}>Sign in with another account</a>
            </Button>
          </div>
        ) : (
          <Button asChild className="w-full">
            <a href={loginUrl}>Sign in with account</a>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
