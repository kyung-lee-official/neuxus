/// <reference types="bun" />

import { serve } from "bun";
import homepage from "./index.html";

const port = Number(process.env.PORT ?? 3104);
const hostname = process.env.HOST ?? "0.0.0.0";
const isDevelopment =
  process.env.NODE_ENV === "development" ||
  process.execArgv.some((arg) => arg === "--hot" || arg === "--watch");

const server = serve({
  port,
  hostname,
  routes: {
    "/*": homepage,
  },
  development: isDevelopment
    ? {
        hmr: true,
        console: true,
        allowedHosts: [".local.chuangbide.com"],
      }
    : false,
});

console.log(
  `neuxus core-web listening on http://${server.hostname}:${server.port}`,
);
