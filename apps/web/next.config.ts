import type { NextConfig } from "next";

/** Standalone chat SPA (`@neuxus/web-chat`) that owns the old `/chat` UI. */
const chatWebUrl = (
  process.env.CHAT_WEB_URL?.trim() || "http://localhost:3005"
).replace(/\/$/, "");

const nextConfig: NextConfig = {
  allowedDevOrigins: ["next.sandbox.local"],
  async redirects() {
    return [
      { source: "/core", destination: "/neuxus", permanent: false },
      {
        source: "/core/:path*",
        destination: "/neuxus/:path*",
        permanent: false,
      },
      {
        source: "/server-settings",
        destination: "/neuxus/server-settings",
        permanent: false,
      },
      {
        source: "/server-settings/:path*",
        destination: "/neuxus/server-settings/:path*",
        permanent: false,
      },
      {
        source: "/knowledge-base",
        destination: "/neuxus/knowledge-base",
        permanent: false,
      },
      {
        source: "/knowledge-base/:path*",
        destination: "/neuxus/knowledge-base/:path*",
        permanent: false,
      },
      // Legacy chat paths now live in apps/web-chat.
      { source: "/chat", destination: `${chatWebUrl}/`, permanent: false },
      {
        source: "/chat/:path*",
        destination: `${chatWebUrl}/:path*`,
        permanent: false,
      },
      { source: "/ask", destination: `${chatWebUrl}/`, permanent: false },
      {
        source: "/auth",
        destination: `${chatWebUrl}/auth`,
        permanent: false,
      },
      {
        source: "/settings",
        destination: `${chatWebUrl}/settings`,
        permanent: false,
      },
      {
        source: "/settings/:path*",
        destination: `${chatWebUrl}/settings/:path*`,
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
