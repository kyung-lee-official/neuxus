/// <reference types="bun" />

// Production static server for the built core SPA. Compose runs it behind
// Caddy; `vite preview` is never used in production.

import { stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("./dist/", import.meta.url)));
const port = Number(process.env.PORT ?? 3009);
const hostname = process.env.HOST ?? "0.0.0.0";

const contentTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

async function findFile(pathname: string): Promise<string | null> {
  const target = resolve(root, pathname.replace(/^\/+/, ""));

  if (target !== root && !target.startsWith(root + sep)) {
    return null;
  }

  const info = await stat(target).catch(() => null);
  if (info?.isFile()) {
    return target;
  }
  if (info?.isDirectory()) {
    const index = join(target, "index.html");
    const indexInfo = await stat(index).catch(() => null);
    if (indexInfo?.isFile()) {
      return index;
    }
  }
  return null;
}

const server = Bun.serve({
  port,
  hostname,
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response("Bad Request", { status: 400 });
    }

    let filePath = await findFile(pathname === "/" ? "index.html" : pathname);

    // Vite assets are hash-named, so a miss is a real 404. Other paths are SPA
    // routes and fall back to index.html.
    if (!filePath && extname(pathname) === "") {
      filePath = await findFile("index.html");
    }
    if (!filePath) {
      return new Response("Not Found", { status: 404 });
    }

    const headers = new Headers({
      "Cache-Control": filePath.startsWith(join(root, "assets") + sep)
        ? "public, max-age=31536000, immutable"
        : "no-cache",
      "Content-Type":
        contentTypes[extname(filePath)] ?? "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });

    if (request.method === "HEAD") {
      return new Response(null, { headers });
    }
    return new Response(Bun.file(filePath), { headers });
  },
});

console.log(
  `neuxus core-web listening on http://${server.hostname}:${server.port}`,
);
