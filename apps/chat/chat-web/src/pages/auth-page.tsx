import { AuthPanel } from "@/chat/components/auth-panel";

export function AuthPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10 sm:px-5">
      <div className="mb-6 flex flex-col items-center gap-1">
        <p className="m-0 font-display font-semibold text-foreground text-xl uppercase tracking-wide">
          Chat
        </p>
        <p className="m-0 text-muted-foreground text-sm">Local chat console</p>
      </div>
      <AuthPanel />
    </main>
  );
}
