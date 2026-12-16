import { existsSync } from "node:fs";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  type SimpleGit,
  type SimpleGitProgressEvent,
  simpleGit,
} from "simple-git";
import { CorpusGitError } from "../errors.ts";
import type { StoredCorpusSettings } from "./settings/defaults.ts";
import { CorpusSettings } from "./settings/service.ts";

const DEFAULT_GIT_TIMEOUT_MS = 120_000;
const GIT_TIMEOUT_MS = (() => {
  const configured = Number.parseInt(
    process.env.CORPUS_GIT_TIMEOUT_MS?.trim() ?? "",
    10,
  );
  return Number.isFinite(configured) && configured > 0
    ? configured
    : DEFAULT_GIT_TIMEOUT_MS;
})();
const BRANCH_PATTERN = /^[A-Za-z0-9._/-]+$/;

/** Local checkout of one knowledge base's corpus. */
export function corpusCheckoutDir(knowledgeBaseId: string): string {
  const configured = process.env.CORPUS_DATA_DIR?.trim();
  const root = configured
    ? resolve(configured)
    : resolve(import.meta.dir, "../../../data/corpus");
  return join(root, knowledgeBaseId);
}

function gitDir(checkout: string): string {
  return join(checkout, ".git");
}

function assertSafeGitArg(value: string, label: string): void {
  if (value.startsWith("-")) {
    throw new CorpusGitError(400, `${label} must not start with -`);
  }
}

function assertSafeBranch(branch: string): void {
  assertSafeGitArg(branch, "branch");
  if (!BRANCH_PATTERN.test(branch)) {
    throw new CorpusGitError(400, "branch contains unsupported characters");
  }
}

function redact(text: string): string {
  return text
    .replace(/https?:\/\/[^/\s]+@/gi, "https://***@")
    .replace(/git@[^:\s]+/gi, "git@***")
    .trim();
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * A `simple-git` instance bound to `cwd`. `GIT_TERMINAL_PROMPT=0` keeps a bad
 * credential from hanging on an interactive prompt; the block timeout bounds
 * every command. `onProgress` (clone only) enables the progress plugin.
 *
 * simple-git refuses `GIT_SSH_COMMAND` by default because an SSH command can
 * run arbitrary programs. The container sets it to the fixed read-only corpus
 * deploy key (`deploy/compose.yaml`), never from request input, so the instance
 * opts in with `allowUnsafeSshCommand`.
 */
function gitFor(
  cwd?: string,
  onProgress?: (event: SimpleGitProgressEvent) => void,
): SimpleGit {
  return simpleGit({
    baseDir: cwd ?? process.cwd(),
    timeout: { block: GIT_TIMEOUT_MS },
    unsafe: { allowUnsafeSshCommand: true },
    ...(onProgress ? { progress: onProgress } : {}),
  }).env({ ...process.env, GIT_TERMINAL_PROMPT: "0" });
}

async function usesLfs(checkout: string): Promise<boolean> {
  try {
    const attributes = await readFile(join(checkout, ".gitattributes"), "utf8");
    return attributes
      .split(/\r?\n/)
      .some(
        (line) => !line.trim().startsWith("#") && /\bfilter=lfs\b/.test(line),
      );
  } catch {
    return false;
  }
}

/** Download and smudge LFS objects, replacing any pointer files in the checkout. */
async function hydrateLfs(checkout: string): Promise<void> {
  if (!(await usesLfs(checkout))) return;
  try {
    await gitFor(checkout).raw(["lfs", "pull"]);
  } catch (err) {
    if (err instanceof CorpusGitError) throw err;
    throw new CorpusGitError(
      500,
      `Git LFS download failed: ${redact(errorMessage(err)) || "git lfs pull failed"}`,
    );
  }
}

async function requireHeadSha(checkout: string): Promise<string> {
  let sha: string;
  try {
    sha = (await gitFor(checkout).revparse(["HEAD"])).trim();
  } catch (err) {
    throw new CorpusGitError(
      500,
      redact(errorMessage(err)) || "Could not read HEAD",
    );
  }
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) {
    throw new CorpusGitError(500, "Unexpected git HEAD output");
  }
  return sha;
}

async function requireRepoUrl(
  knowledgeBaseId: string,
): Promise<StoredCorpusSettings & { repoUrl: string }> {
  const settings = await CorpusSettings.load(knowledgeBaseId);
  if (!settings.repoUrl) {
    throw new CorpusGitError(400, "Save a repo URL first.");
  }
  assertSafeGitArg(settings.repoUrl, "repo URL");
  if (settings.branch) assertSafeBranch(settings.branch);
  return { ...settings, repoUrl: settings.repoUrl };
}

async function cloneIntoCheckout(
  settings: StoredCorpusSettings & { repoUrl: string },
  checkout: string,
  onProgress?: (event: SimpleGitProgressEvent) => void,
): Promise<void> {
  if (existsSync(gitDir(checkout))) {
    throw new CorpusGitError(409, "Already cloned. Use Pull.");
  }
  if (existsSync(checkout)) {
    throw new CorpusGitError(
      409,
      "Checkout path exists but is not a git repo.",
    );
  }

  await mkdir(join(checkout, ".."), { recursive: true });
  const args: string[] = [];
  if (settings.branch) {
    args.push("--branch", settings.branch, "--single-branch");
  }
  try {
    await gitFor(undefined, onProgress).clone(settings.repoUrl, checkout, args);
    await hydrateLfs(checkout);
  } catch (err) {
    if (existsSync(checkout) && !existsSync(gitDir(checkout))) {
      await rm(checkout, { recursive: true, force: true });
    }
    if (err instanceof CorpusGitError) throw err;
    throw new CorpusGitError(
      500,
      redact(errorMessage(err)) || "git clone failed",
    );
  }
}

async function pullInCheckout(
  settings: StoredCorpusSettings & { repoUrl: string },
  checkout: string,
  onStage?: (stage: PullStage) => void,
): Promise<void> {
  if (!existsSync(gitDir(checkout))) {
    throw new CorpusGitError(400, "Not cloned yet. Use Clone.");
  }

  const git = gitFor(checkout);
  try {
    onStage?.("fetch");
    await git.fetch("origin");
    if (settings.branch) {
      onStage?.("checkout");
      await git.checkout(settings.branch);
    }
    onStage?.("merge");
    await git.pull(undefined, undefined, ["--ff-only"]);
    await hydrateLfs(checkout);
  } catch (err) {
    if (err instanceof CorpusGitError) throw err;
    throw new CorpusGitError(
      500,
      redact(errorMessage(err)) || "git pull failed",
    );
  }
}

/** Clone progress the UI cares about. */
export type CloneProgress = {
  phase: "receiving" | "resolving" | "checking-out";
  percent: number;
  processed?: number;
  total?: number;
};

/** Pull stages the UI cares about. */
export type PullStage = "fetch" | "checkout" | "merge";

/** Clone, mapping git progress to the phases the UI renders. */
export async function cloneCorpusStream(
  knowledgeBaseId: string,
  onProgress: (progress: CloneProgress) => void,
): Promise<StoredCorpusSettings> {
  const settings = await requireRepoUrl(knowledgeBaseId);
  const checkout = corpusCheckoutDir(knowledgeBaseId);
  await cloneIntoCheckout(settings, checkout, (event) => {
    const phase =
      event.stage === "receiving"
        ? "receiving"
        : event.stage === "resolving"
          ? "resolving"
          : event.stage === "checking"
            ? "checking-out"
            : null;
    if (phase === null) return;
    onProgress({
      phase,
      percent: event.progress,
      processed: event.processed,
      total: event.total,
    });
  });
  const sha = await requireHeadSha(checkout);
  return CorpusSettings.saveLastSyncedSha(knowledgeBaseId, sha);
}

/** Pull with stage transitions emitted as each git subcommand starts. */
export async function pullCorpusStream(
  knowledgeBaseId: string,
  onStage: (stage: PullStage) => void,
): Promise<StoredCorpusSettings> {
  const settings = await requireRepoUrl(knowledgeBaseId);
  const checkout = corpusCheckoutDir(knowledgeBaseId);
  await pullInCheckout(settings, checkout, onStage);
  const sha = await requireHeadSha(checkout);
  return CorpusSettings.saveLastSyncedSha(knowledgeBaseId, sha);
}
