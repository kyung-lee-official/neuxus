import { AuthPanel } from "@/chat/components/auth-panel";

export function AuthPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <p className="mb-6 font-display text-muted-foreground text-sm uppercase tracking-wide">
        CHAT
      </p>
      <AuthPanel />
    </main>
  );
}
