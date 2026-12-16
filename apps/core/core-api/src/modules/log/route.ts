import { Elysia, status } from "elysia";
import { API_TAGS, bearerSecurity } from "../../shared/openapi.ts";
import { adminAuth } from "../admin-auth/index.ts";
import { deleteAllLogs } from "./dal.ts";
import { LogModel } from "./model.ts";
import { Logs } from "./service.ts";
import { logSettings } from "./settings/route.ts";

const logDetail = {
  security: [bearerSecurity],
  tags: [API_TAGS.log],
};

/**
 * Admin log HTTP: sink settings at `/log/settings`, `app_log` purge at
 * `/log/purge`. The module's domain API (logger, settings, transport) is
 * exported from `index.ts`.
 */
export const logRoutes = new Elysia({ prefix: "/log" })
  .use(adminAuth)
  .use(logSettings)
  .get(
    "/",
    async ({ query }) => {
      try {
        return await Logs.list(query);
      } catch (err) {
        if (
          err instanceof Error &&
          (err.message === "Invalid log level" ||
            err.message === "Invalid log cursor" ||
            err.message === "Invalid log date range")
        ) {
          throw status(400, { error: err.message });
        }
        throw err;
      }
    },
    {
      requireMember: true,
      detail: {
        ...logDetail,
        summary: "List persisted log entries",
        description:
          "Newest-first `app_log` pages. Optional exact `level` and `name` filters, full-text `q` (message/name/JSON metadata), inclusive ISO timestamp range `from`/`to`, per-page `limit` (1–100), and opaque `cursor`.",
      },
    },
  )
  .post("/purge", async () => ({ deleted: await deleteAllLogs() }), {
    requireMember: true,
    response: LogModel.logPurgeResponse,
    detail: {
      ...logDetail,
      summary: "Purge persisted log entries",
      description: "Deletes every row in `app_log`.",
    },
  });
