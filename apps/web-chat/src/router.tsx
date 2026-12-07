import { Navigate, Route, Routes } from "react-router-dom";
import { AuthPage } from "./pages/auth-page";
import { ChatPage } from "./pages/chat-page";
import { GlobalSettingsPage } from "./pages/global-settings-page";
import { MyLogsPage } from "./pages/my-logs-page";
import { UserSettingsPage } from "./pages/user-settings-page";

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<ChatPage />} />
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/settings" element={<GlobalSettingsPage />} />
      <Route path="/settings/logs" element={<MyLogsPage />} />
      <Route path="/settings/:userId" element={<UserSettingsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
