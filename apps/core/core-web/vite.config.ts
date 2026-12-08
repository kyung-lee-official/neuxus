import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const configured = Number.parseInt(env.PORT ?? "", 10);
  const port =
    Number.isFinite(configured) && configured > 0 ? configured : 3009;

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      port,
      strictPort: true,
      allowedHosts: [".local.chuangbide.com"],
    },
    preview: {
      port,
      strictPort: true,
    },
  };
});
