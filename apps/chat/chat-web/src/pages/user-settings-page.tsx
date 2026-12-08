import { useParams } from "react-router-dom";
import { SettingsPanel } from "@/chat/components/settings-panel";

export function UserSettingsPage() {
  const { userId } = useParams();

  return (
    <main className="flex min-h-dvh flex-col items-center px-5 pt-16 pb-16">
      <p className="mb-6 font-display text-muted-foreground text-sm uppercase tracking-wide">
        CHAT
      </p>
      <SettingsPanel userId={userId ?? ""} />
    </main>
  );
}
