import { useEffect } from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { ProviderListPanel } from "@/neuxus/components/provider-list-panel";
import { ServerSettingsPanel } from "@/neuxus/components/server-settings-panel";
import { chatWebUrl } from "@/shared/lib/env";
import { KnowledgeBaseDetailPage } from "./pages/knowledge-base-detail-page";
import { KnowledgeBaseListPage } from "./pages/knowledge-base-list-page";
import { KnowledgeBaseUploadPage } from "./pages/knowledge-base-upload-page";
import { LearnGuidePage } from "./pages/learn-guide-page";
import { LearnPage } from "./pages/learn-page";
import { LogsPage } from "./pages/logs-page";
import { MembersPage } from "./pages/members-page";
import { NeuxusLayout } from "./pages/neuxus-layout";
import { ProviderPage } from "./pages/provider-page";
import { RetrievalPage } from "./pages/retrieval-page";
import { ServiceTokensPage } from "./pages/service-tokens-page";

/** Keeps old non-prefixed paths (`/core`, `/server-settings`, ...) working. */
function PrefixRedirect({ to }: { to: string }) {
  const params = useParams();
  const splat = params["*"];
  return <Navigate to={splat ? `${to}/${splat}` : to} replace />;
}

/** Hands legacy chat paths to the standalone SPA. */
function ExternalRedirect({ base }: { base: string }) {
  const params = useParams();
  const splat = params["*"];
  const target = splat ? `${base}/${splat}` : base;

  useEffect(() => {
    window.location.replace(target);
  }, [target]);

  return null;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/neuxus" replace />} />
      <Route
        path="/neuxus"
        element={<Navigate to="/neuxus/server-settings" replace />}
      />

      <Route path="/neuxus" element={<NeuxusLayout />}>
        <Route path="knowledge-base" element={<KnowledgeBaseListPage />} />
        <Route
          path="knowledge-base/:kbId"
          element={<KnowledgeBaseDetailPage />}
        />
        <Route
          path="knowledge-base/:kbId/upload"
          element={<KnowledgeBaseUploadPage />}
        />
        <Route path="learn" element={<LearnPage />} />
        <Route path="learn/:slug" element={<LearnGuidePage />} />
        <Route path="retrieval" element={<RetrievalPage />} />
        <Route path="server-settings" element={<ServerSettingsPanel />} />
        <Route path="logs" element={<LogsPage />} />
        <Route path="service-tokens" element={<ServiceTokensPage />} />
        <Route path="members" element={<MembersPage />} />
        <Route
          path="server-settings/providers"
          element={<ProviderListPanel />}
        />
        <Route
          path="server-settings/providers/:providerId"
          element={<ProviderPage />}
        />
      </Route>

      <Route path="/core/*" element={<PrefixRedirect to="/neuxus" />} />
      <Route
        path="/server-settings/*"
        element={<PrefixRedirect to="/neuxus/server-settings" />}
      />
      <Route
        path="/knowledge-base/*"
        element={<PrefixRedirect to="/neuxus/knowledge-base" />}
      />

      <Route
        path="/chat/*"
        element={<ExternalRedirect base={chatWebUrl()} />}
      />
      <Route path="/ask" element={<ExternalRedirect base={chatWebUrl()} />} />
      <Route
        path="/auth"
        element={<ExternalRedirect base={`${chatWebUrl()}/auth`} />}
      />
      <Route
        path="/settings/*"
        element={<ExternalRedirect base={`${chatWebUrl()}/settings`} />}
      />

      <Route path="*" element={<Navigate to="/neuxus" replace />} />
    </Routes>
  );
}
