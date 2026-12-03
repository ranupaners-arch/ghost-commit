import type { Octokit } from "octokit";

export type ChangeSummary = {
  repo: string;
  branch: string;
  author: string;
  messages: string[];
  files: string[];
  excerpt: string;
  quiet: boolean;
};

export const MAX_DIFF_CHARS = 8000;
export const MAX_FILES = 20;

/** Fetch the diff (files + patch text) of a pull request. */
export async function fetchPullRequestDiff(
  octokit: Octokit,
  owner: string,
  repo: string,
  prNumber: number,
): Promise<{ filename: string; patch?: string }[]> {
  const { data } = await octokit.rest.pulls.listFiles({
    owner,
    repo,
    pull_number: prNumber,
    per_page: 100,
  });
  return data.map((f) => ({ filename: f.filename, patch: f.patch }));
}

/** Fetch the diff of a push (base -> head). */
export async function fetchPushDiff(
  octokit: Octokit,
  owner: string,
  repo: string,
  base: string,
  head: string,
): Promise<{ filename: string; patch?: string }[]> {
  const { data } = await octokit.rest.repos.compareCommits({
    owner,
    repo,
    base,
    head,
  });
  return (data.files ?? []).map((f) => ({ filename: f.filename, patch: f.patch }));
}

/** Fetch the diff of a single commit (used when a push has no usable base, e.g. a new branch). */
export async function fetchCommitDiff(
  octokit: Octokit,
  owner: string,
  repo: string,
  sha: string,
): Promise<{ filename: string; patch?: string }[]> {
  const { data } = await octokit.rest.repos.getCommit({ owner, repo, ref: sha });
  return (data.files ?? []).map((f) => ({ filename: f.filename, patch: f.patch }));
}

/** Build a budgeted change summary from raw diff files. Pure function. */
export function summarizeDiff(
  repo: string,
  branch: string,
  author: string,
  messages: string[],
  diffFiles: { filename: string; patch?: string }[],
): ChangeSummary {
  const files = diffFiles.slice(0, MAX_FILES).map((f) => f.filename);
  let excerpt = diffFiles
    .slice(0, MAX_FILES)
    .map((f) => `--- ${f.filename}\n${f.patch ?? ""}`)
    .join("\n");
  if (excerpt.length > MAX_DIFF_CHARS) {
    excerpt = excerpt.slice(0, MAX_DIFF_CHARS) + "\n... (diff truncated)";
  }
  return {
    repo,
    branch,
    author,
    messages,
    files,
    excerpt,
    quiet: diffFiles.length === 0,
  };
}
