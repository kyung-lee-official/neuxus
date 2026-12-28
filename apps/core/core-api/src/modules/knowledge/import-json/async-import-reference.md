# Async import reference: omni async-processing

Source reviewed:

`C:\Data\user-data\projects\typescript\omni-cbd\apps\omni\src\modules\async-processing`

Schema reviewed:

`C:\Data\user-data\projects\typescript\omni-cbd\packages\database\prisma\schema\async-processing.prisma`

## Neuxus decision

Neuxus uses PostgreSQL only for asynchronous JSON imports. Redis and BullMQ are
not part of the design. The durable job, manifest, progress, error, and worker
claim pattern from omni is adapted to PostgreSQL; the Redis queue, pub/sub, and
lock details below are reference only.

## Flow in omni

1. **Job creation**
   - `orchestrator.ts` validates source specs, creates a queued
     `ProcessingJob` and `ProcessingManifest` in one transaction, and enqueues
     the job on BullMQ.
   - A global-per-domain lock prevents overlapping active jobs.
   - Manifest stores sources and domain-specific context such as import
     parameters.

2. **Worker execution**
   - `worker.ts` uses a BullMQ `Worker` with concurrency 1.
   - Claims a queued job with a conditional update to `processing`.
   - Verifies local/object source locators, invokes the registered domain
     runner, and forwards progress callbacks.
   - Publishes progress and terminal events through Redis pub/sub.
   - On success or failure, updates `ProcessingJob`, stores validation errors in
     `ProcessingJobError`, clears abort state, and deletes temporary source
     files.

3. **Read side**
   - `route.ts` exposes job list/detail, error reports as JSONL, and an SSE
     stream.
   - `sse.ts` sends the initial PostgreSQL snapshot, subscribes to Redis
     progress/terminal channels, and closes on terminal events.
   - `response-mapper.ts` returns a stable job response DTO.

4. **Operational safeguards**
   - Active job lock uses Redis `SET NX EX` with a Lua release.
   - Stale processing leases are recovered.
   - Workers and queues have shutdown cleanup.

## Gaps against neuxus today

- `apps/core/core-api` has no Redis or BullMQ dependency.
- `deploy/compose.yaml` currently has `core-api`, `core-web`, and `ollama`; it
  has no Redis service.
- Neuxus has `BoundedQueue` for in-process log draining, but no durable
  job/worker subsystem.
- Neuxus currently has process-global `Corpus` operation state and SSE, not
  durable job history.

## Questions to settle

- Which omni behaviors are mandatory for JSON processing: cancellation, error
  report, job history, concurrent jobs per knowledge base, or only durable
  status and SSE?
- Should the PostgreSQL worker run inside the `core-api` process or as a
  separate process?
- Should SSE poll PostgreSQL periodically or use PostgreSQL `LISTEN`/`NOTIFY`?
