import type { Octokit } from "octokit";
import { claim, dequeue, putStory, release, type QueuedEvent } from "./cache.js";
import { getAudioUrl } from "./audio.js";
import { postCommitComment, postPrComment } from "./comment.js";
import {
  fetchCommitDiff,
  fetchPullRequestDiff,
  fetchPushDiff,
  summarizeDiff,
  type ChangeSummary,
} from "./diff.js";
import { tryConsume } from "./limit.js";
import { validateStory, type StoryGenerator } from "./story.js";

const ZERO_SHA = /^0+$/;
const PR_ACTIONS = new Set(["opened", "reopened", "synchronize", "ready_for_review"]);
const MAX_MESSAGES = 10;
const MAX_MESSAGE_CHARS = 200;

export type EventContext = {
  kind: "push" | "pull_request";
  owner: string;
  repo: string;
  installationId: number;
  sha: string;
  branch: string;
  author: string;
  messages: string[];
  prNumber?: number;
  base?: string;
};

type Json = Record<string, unknown>;

function obj(v: unknown): Json {
  return typeof v === "object" && v !== null ? (v as Json) : {};
}
function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}
function cleanMessages(list: string[]): string[] {
  return list
    .filter(Boolean)
    .slice(0, MAX_MESSAGES)
    .map((m) => m.slice(0, MAX_MESSAGE_CHARS));
}

/**
 * Turn a raw webhook payload into the facts the worker needs.
 * Returns null for payloads that should be skipped (unsupported action, deleted branch, malformed).
 */
export function extractContext(
  event: "push" | "pull_request",
  payload: unknown,
): EventContext | null {
  const p = obj(payload);
  const [owner = "", repo = ""] = str(obj(p.repository).full_name).split("/");
  if (!owner || !repo) return null;
  const installationId = obj(p.installation).id;
  if (typeof installationId !== "number") return null;
  // Skip bots (Dependabot, Renovate, ...): no stories for automated changes.
  if (str(obj(p.sender).type) === "Bot") return null;

  if (event === "pull_request") {
    if (!PR_ACTIONS.has(str(p.action))) return null;
    const pr = obj(p.pull_request);
    const sha = str(obj(pr.head).sha);
    const number = typeof pr.number === "number" ? pr.number : Number(p.number);
    const author = str(obj(pr.user).login);
    if (!sha || !Number.isInteger(number) || !author) return null;
    return {
      kind: "pull_request",
      installationId,
      owner,
      repo,
      sha,
      branch: str(obj(pr.head).ref),
      author,
      messages: cleanMessages([str(pr.title)]),
      prNumber: number,
    };
  }

  const sha = str(p.after);
  if (p.deleted === true || !sha || ZERO_SHA.test(sha)) return null;
  const before = str(p.before);
  const commits = Array.isArray(p.commits) ? p.commits.map(obj) : [];
  const author =
    str(obj(p.sender).login) || str(obj(p.pusher).name) || str(obj(obj(p.head_commit).author).username);
  if (!author) return null;
  return {
    kind: "push",
    installationId,
    owner,
    repo,
    sha,
    branch: str(p.ref).replace(/^refs\/heads\//, ""),
    author,
    messages: cleanMessages(commits.map((c) => str(c.message).split("\n")[0] ?? "")),
    base: before && !ZERO_SHA.test(before) ? before : undefined,
  };
}

export type WorkerDeps = {
  getOctokit: (installationId: number) => Promise<Octokit>;
  generator: StoryGenerator;
  publicUrl: string;
  log?: (fields: Record<string, unknown>) => void;
};

export type Outcome = "posted" | "skipped" | "duplicate" | "rate-limited" | "invalid-story" | "error";

const defaultLog = (fields: Record<string, unknown>) => console.log(JSON.stringify(fields));

/** Run one event through diff -> story -> comment -> cache. Never logs diff contents or secrets. */
export async function processEvent(deps: WorkerDeps, item: QueuedEvent): Promise<Outcome> {
  const log = deps.log ?? defaultLog;
  const started = Date.now();
  const ctx = extractContext(item.event, item.payload);
  const base = { event: item.event, delivery: item.delivery };
  if (!ctx) {
    log({ ...base, outcome: "skipped", latencyMs: Date.now() - started });
    return "skipped";
  }
  const repoName = `${ctx.owner}/${ctx.repo}`;
  if (!claim(ctx.sha)) {
    log({ ...base, repo: repoName, outcome: "duplicate", latencyMs: Date.now() - started });
    return "duplicate";
  }

  let outcome: Outcome = "error";
  try {
    if (!tryConsume(ctx.installationId)) {
      outcome = "rate-limited";
      return outcome;
    }
    const octokit = await deps.getOctokit(ctx.installationId);
    const files =
      ctx.kind === "pull_request"
        ? await fetchPullRequestDiff(octokit, ctx.owner, ctx.repo, ctx.prNumber as number)
        : ctx.base
          ? await fetchPushDiff(octokit, ctx.owner, ctx.repo, ctx.base, ctx.sha)
          : await fetchCommitDiff(octokit, ctx.owner, ctx.repo, ctx.sha);
    const summary: ChangeSummary = summarizeDiff(
      repoName,
      ctx.branch,
      ctx.author,
      ctx.messages,
      files,
    );

    const story = await deps.generator.generate(summary);
    const problems = validateStory(story, summary);
    if (problems.length > 0) {
      log({ ...base, repo: repoName, outcome: "invalid-story", problems });
      outcome = "invalid-story";
      return outcome;
    }

    const audioUrl = getAudioUrl(story, deps.publicUrl);
    if (ctx.kind === "pull_request") {
      await postPrComment(octokit, ctx.owner, ctx.repo, ctx.prNumber as number, story, audioUrl);
    } else {
      await postCommitComment(octokit, ctx.owner, ctx.repo, ctx.sha, story, audioUrl);
    }
    putStory(ctx.sha, story);
    outcome = "posted";
    return outcome;
  } catch (err) {
    log({
      ...base,
      repo: repoName,
      outcome: "error",
      error: err instanceof Error ? err.name : "unknown",
    });
    return "error";
  } finally {
    release(ctx.sha);
    if (outcome !== "error" && outcome !== "invalid-story") {
      log({ ...base, repo: repoName, outcome, latencyMs: Date.now() - started });
    }
  }
}

/** Process every queued event, one at a time. */
export async function drainQueue(deps: WorkerDeps): Promise<void> {
  for (let item = dequeue(); item; item = dequeue()) {
    await processEvent(deps, item);
  }
}
