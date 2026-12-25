import { CircleAlert, ShieldCheck, UserX } from "lucide-react";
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
      <CardHeader className="gap-2 pb-2">
        <div className="mb-2 grid size-11 place-items-center rounded-xl bg-link/15 text-link ring-1 ring-link/20">
          {notMember ? (
            <UserX className="size-5" aria-hidden="true" />
          ) : (
            <ShieldCheck className="size-5" aria-hidden="true" />
          )}
        </div>
        <p className="m-0 font-display font-semibold text-link text-xs uppercase tracking-widest">
          NEUXUS
        </p>
        <CardTitle className="text-2xl">
          {notMember ? "Not authorized" : "Sign in"}
        </CardTitle>
        <CardDescription>
          {notMember
            ? "Your account is signed in, but it is not a neuxus member. Ask the admin or a moderator to add your account, or sign out and use another account."
            : "Use your account to continue. Only neuxus members (the admin and moderators) can access this UI."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {message ? (
          <p
            role="alert"
            className="m-0 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-destructive text-sm leading-relaxed"
          >
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <span>{message}</span>
          </p>
        ) : null}
        {notMember ? (
          <>
            {onSignOut ? (
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full"
                onClick={onSignOut}
              >
                Sign out
              </Button>
            ) : null}
            <Button asChild className="h-10 w-full">
              <a href={loginUrl}>Sign in with another account</a>
            </Button>
          </>
        ) : (
          <Button asChild className="h-10 w-full">
            <a href={loginUrl}>Sign in with account</a>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
