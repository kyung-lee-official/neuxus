import { GlobalSettingsPanel } from "@/chat/components/global-settings-panel";

export function GlobalSettingsPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center px-4 pt-12 pb-16 sm:px-5 sm:pt-16">
      <p className="mb-6 font-display font-semibold text-muted-foreground text-sm uppercase tracking-wide">
        Chat
      </p>
      <GlobalSettingsPanel />
    </main>
  );
}
