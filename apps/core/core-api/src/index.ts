import { openapi } from "@elysia/openapi";
import { cors } from "@elysiajs/cors";
import {
  configure,
  getConsoleSink,
  type LogRecord as LogTapeRecord,
} from "@logtape/logtape";
import { Elysia, status } from "elysia";
import { adminAuthRoutes } from "./modules/admin-auth/route.ts";
import { health } from "./modules/health/route.ts";
import { knowledgeBasesRead } from "./modules/knowledge/knowledge-bases/read-route.ts";
import { RecordsEmbed } from "./modules/knowledge/records/service.ts";
import { knowledge } from "./modules/knowledge/route.ts";
import { Logger, LogSettings, PostgresTransport } from "./modules/log/index.ts";
import { logRoutes } from "./modules/log/route.ts";
import { members } from "./modules/members/route.ts";
import { messages } from "./modules/messages/route.ts";
import { modelProviders } from "./modules/model-providers/route.ts";
import { models } from "./modules/models/route.ts";
import { adminRetrieve } from "./modules/retrieve/admin-route.ts";
import { retrieve } from "./modules/retrieve/route.ts";
import { serverSetting } from "./modules/server-setting/route.ts";
import { serviceTokens } from "./modules/service-tokens/route.ts";
import { API_PREFIX, serverPort } from "./shared/config.ts";
import { apiTagList, bearerSecurityScheme } from "./shared/openapi.ts";
import {
  ProtocolError,
  protocolErrorBody,
  requestIdFrom,
} from "./shared/protocol.ts";

const logSettings = await LogSettings.load();
const usePostgres = logSettings.sinks.includes("postgres");
if (usePostgres) {
  Logger.setTransport(
    new PostgresTransport({ capacity: logSettings.queueSize }),
  );
}

const admin = new Elysia({ prefix: "/admin" })
  .use(adminAuthRoutes)
  .use(adminRetrieve)
  .use(knowledge)
  .use(modelProviders)
  .use(logRoutes)
  .use(serverSetting)
  .use(serviceTokens)
  .use(members);

function messageFromRecord(record: LogTapeRecord): string {
  return record.message
    .map((part) => (typeof part === "string" ? part : JSON.stringify(part)))
    .join("");
}

const appLogSink = (record: LogTapeRecord) => {
  if (!usePostgres) return;
  Logger.getTransport().enqueueDirect({
    level: record.level === "warning" ? "warn" : record.level,
    msg: messageFromRecord(record),
    name: record.category.join("."),
    userId: null,
    meta: { ...record.properties },
    time: new Date(record.timestamp).toISOString(),
  });
};

await configure({
  sinks: { console: getConsoleSink(), appLog: appLogSink },
  loggers: [
    {
      category: ["neuxus", "retrieve"],
      lowestLevel: "warning",
      sinks: ["console", "appLog"],
    },
  ],
});

const app = new Elysia({ prefix: API_PREFIX })
  .use(
    openapi({
      documentation: {
        info: {
          title: "neuxus API",
          version: "0.0.1",
          description:
            "Bun + Elysia HTTP API for the neuxus: knowledge base, model providers, logs, and server settings. neuxus routes authenticate with a service token.",
        },
        tags: apiTagList,
        components: {
          securitySchemes: {
            Bearer: bearerSecurityScheme,
          },
        },
      },
    }),
  )
  .use(
    cors({
      origin: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "x-api-key",
        "anthropic-version",
        "anthropic-beta",
        "X-Neuxus-Extensions",
        "X-Request-Id",
      ],
      exposeHeaders: ["X-Request-Id", "X-Neuxus-Code"],
    }),
  )
  .onRequest(({ request, set }) => {
    set.headers["X-Request-Id"] = requestIdFrom(request);
  })
  .onError(({ code, error, request, set }) => {
    set.headers["X-Request-Id"] = requestIdFrom(request);
    const path = new URL(request.url).pathname;
    const protocolPath =
      path === `${API_PREFIX}/retrieve` || path.startsWith(`${API_PREFIX}/v1/`);

    if (error instanceof ProtocolError) {
      set.headers["X-Neuxus-Code"] = error.code;
      return status(error.statusCode, protocolErrorBody(error));
    }
    if (code === "PARSE") {
      if (protocolPath) {
        set.headers["X-Neuxus-Code"] = "invalid_request";
        return status(400, {
          type: "error" as const,
          error: {
            type: "invalid_request_error" as const,
            message: "Invalid JSON body",
          },
        });
      }
      return status(400, { error: "Invalid JSON body" });
    }
    if (code === "NOT_FOUND") {
      return status(404, { error: "Not found" });
    }
    if (code === "VALIDATION") {
      if (protocolPath) {
        set.headers["X-Neuxus-Code"] = "invalid_request";
        return status(400, {
          type: "error" as const,
          error: {
            type: "invalid_request_error" as const,
            message: error instanceof Error ? error.message : String(error),
          },
        });
      }
      return status(400, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    if (error instanceof Error) {
      console.error(`[http:${code}] ${request.method} ${path}`, error);
      if (protocolPath) {
        set.headers["X-Neuxus-Code"] = "internal_error";
        return status(500, {
          type: "error" as const,
          error: {
            type: "api_error" as const,
            message: "Internal Server Error",
          },
        });
      }
      return status(500, {
        error: error.message || "Internal Server Error",
      });
    }
  })
  .use(health)
  .use(messages)
  .use(retrieve)
  .use(models)
  .use(knowledgeBasesRead)
  .use(admin)
  .listen(serverPort());

RecordsEmbed.startWorker();

if (usePostgres) {
  Logger.startWorker();
  Logger.installShutdownHandlers(logSettings.drainTimeoutMs);
}

console.log(`neuxus API listening on http://localhost:${app.server?.port}`);
console.log(
  `OpenAPI docs: http://localhost:${app.server?.port}${API_PREFIX}/openapi`,
);
console.log(
  `OpenAPI spec: http://localhost:${app.server?.port}${API_PREFIX}/openapi/json`,
);
console.log(
  "neuxus business routes require a service token issued by the admin UI.",
);
console.log(
  `Business API: POST ${API_PREFIX}/v1/messages, POST ${API_PREFIX}/retrieve, GET ${API_PREFIX}/v1/models; GET ${API_PREFIX}/knowledge-bases`,
);
console.log(
  `Admin auth: GET ${API_PREFIX}/admin/login, ${API_PREFIX}/admin/callback, ${API_PREFIX}/admin/session; POST ${API_PREFIX}/admin/logout`,
);
console.log(
  `Admin knowledge: ${API_PREFIX}/admin/knowledge-bases, ${API_PREFIX}/admin/knowledge-bases/:kbId/pages, /uploads, /corpus/*`,
);
console.log(
  `Admin settings: ${API_PREFIX}/admin/retriever/settings, ${API_PREFIX}/admin/model-providers, ${API_PREFIX}/admin/log, ${API_PREFIX}/admin/server-setting`,
);
console.log(
  `Admin members: ${API_PREFIX}/admin/members (admin + moderators; only an admin removes members)`,
);

export type App = typeof app;
export default app;
