import { GlobalSettingsPanel } from "@/chat/components/global-settings-panel";

export function GlobalSettingsPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center px-5 pt-16 pb-16">
      <p className="mb-6 font-display text-muted-foreground text-sm uppercase tracking-wide">
        CHAT
      </p>
      <GlobalSettingsPanel />
    </main>
  );
}
