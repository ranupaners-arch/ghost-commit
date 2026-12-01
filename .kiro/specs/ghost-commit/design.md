# Design — Ghost Commit

## Overview

A thin Vercel serverless webhook that verifies GitHub signatures, fetches diffs with Octokit, asks the Kiro agent to narrate the change as a horror story under a strict JSON schema, and posts the story as a PR/commit comment. An in-memory SHA cache provides idempotency for v1.

## Architecture

```
GitHub webhook (push / pull_request)
        │  X-Hub-Signature-256
        ▼
api/webhook.ts ──► verify signature ──► enqueue event ──► 200 OK
                        │
                        ▼
              worker: fetch diff (Octokit)
                        │
                        ▼
              summarize change (≤ 8,000 chars, ≤ 20 files)
                        │
                        ▼
              Kiro agent → story JSON (schema-validated)
                        │
                        ▼
              post PR/commit comment (+ audio link)
                        │
                        ▼
              cache by commit SHA
```

## Components

### api/webhook.ts

Vercel entrypoint. Parses the raw body (required for signature verification), calls `verifySignature`, enqueues the event, returns 200. No business logic here.

### src/webhook.ts

- `verifySignature(secret, payload, signatureHeader): boolean` — HMAC-SHA256, timing-safe compare.
- `routeEvent(event, payload)` — `push` → commit flow, `pull_request` → PR flow, anything else → ignore.

### src/diff.ts

- `fetchPullRequestDiff(octokit, owner, repo, prNumber)` — returns files + patch text.
- `fetchPushDiff(octokit, owner, repo, base, head)` — same for a push.
- `summarizeDiff(files, maxChars = 8000, maxFiles = 20): ChangeSummary` — repo, branch, author, messages, file list, excerpt. Empty diff → `{ quiet: true }`.

### src/story.ts

- `StoryGenerator` interface: `generate(summary: ChangeSummary): Promise<Story>`.
- `KiroStoryGenerator` — sends the summary + horror prompt to the Kiro agent, parses JSON.
- `validateStory(story, summary): boolean` — schema check: title length, word count, `hauntedFiles` ⊆ diff files, `mood` in the allowed set.
- The horror prompt embeds the tone rules from `.kiro/steering/product.md` and the schema from `PRD.md` §8.

### src/comment.ts

- `postPrComment(octokit, owner, repo, prNumber, story, audioUrl)` — Markdown comment: title, story, audio link.
- `postCommitComment(octokit, owner, repo, sha, story, audioUrl)`.
- Retry at most twice on API failure.

### src/audio.ts

- `getAudioUrl(story): string` — v1 returns the pre-generated sample (`/sample-reading.mp3`) unless a TTS provider is configured; TTS wiring is a stretch goal.

### src/cache.ts

- In-memory `Map<sha, Story>` + a simple FIFO queue for incoming events.
- `hasStory(sha)`, `getStory(sha)`, `putStory(sha, story)`, `enqueue(event)`.

## Data model

```ts
type ChangeSummary = {
  repo: string;
  branch: string;
  author: string;
  messages: string[];
  files: string[];
  excerpt: string;
  quiet: boolean;
};

type Story = {
  title: string;
  story: string;
  mood: "haunted" | "cursed" | "restless" | "quiet-night";
  victim: string;
  hauntedFiles: string[];
  audioText: string;
};
```

## Error handling

- Invalid signature → 401, no processing, minimal log line.
- Octokit failure → log delivery id + error, no retry storm (max 2 attempts for comments only).
- Story schema validation failure → log, post nothing.
- Missing env vars at startup → refuse to serve the webhook route.

## Testing strategy

- `tests/webhook.test.ts` — valid/invalid/missing signature; unsupported event ignored.
- `tests/diff.test.ts` — summarizer caps (chars/files), empty-diff quiet path.
- `tests/story-schema.test.ts` — valid story passes; invented file, overlong story, bad mood fail.
- Manual end-to-end: webhook on a test repo, push → story comment within 60 seconds.
