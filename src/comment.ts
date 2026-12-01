import type { Octokit } from "octokit";
import type { Story } from "./story.js";
import { renderComment } from "./story.js";

const MAX_ATTEMPTS = 2;

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === MAX_ATTEMPTS) throw err;
    }
  }
  throw lastError;
}

/** Post the story as a comment on a pull request. */
export async function postPrComment(
  octokit: Octokit,
  owner: string,
  repo: string,
  prNumber: number,
  story: Story,
  audioUrl: string,
): Promise<void> {
  await withRetry(() =>
    octokit.rest.issues.createComment({
      owner,
      repo,
      issue_number: prNumber,
      body: renderComment(story, audioUrl),
    }),
  );
}

/** Post the story as a comment on a commit (direct pushes). */
export async function postCommitComment(
  octokit: Octokit,
  owner: string,
  repo: string,
  sha: string,
  story: Story,
  audioUrl: string,
): Promise<void> {
  await withRetry(() =>
    octokit.rest.repos.createCommitComment({
      owner,
      repo,
      commit_sha: sha,
      body: renderComment(story, audioUrl),
    }),
  );
}
