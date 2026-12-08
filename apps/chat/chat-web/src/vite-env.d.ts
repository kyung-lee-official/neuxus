/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CHAT_API_URL?: string;
  readonly VITE_NEUXUS_WEB_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
