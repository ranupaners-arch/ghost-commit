# Requirements — Ghost Commit (Kiroween 2026)

## Introduction

Ghost Commit is a GitHub bot that turns commit history into short AI-narrated horror stories. This spec covers the v1 scope needed to submit to Kiroween 2026 before Fri 4 Dec 2026, 12:00 PT.

## Glossary

- **Story:** the generated horror narration, returned as JSON per the schema in `PRD.md` §8.
- **Delivery:** one GitHub webhook HTTP request, identified by `X-GitHub-Delivery`.
- **Change summary:** the budgeted text built from a diff (repo, branch, author, commit messages, file list, diff excerpt).

## Requirements

### Requirement 1: Webhook receiver

**User Story:** As a repo maintainer, I want to point a GitHub webhook at Ghost Commit, so that pushes and PRs trigger stories.

#### Acceptance Criteria

1. WHEN GitHub sends a `push` or `pull_request` event to `POST /api/webhook`, THE SYSTEM SHALL respond 200 within 2 seconds and process the event asynchronously.
2. WHEN the `X-Hub-Signature-256` header is missing or does not match the configured `WEBHOOK_SECRET`, THE SYSTEM SHALL respond 401 and process nothing.
3. WHEN an unsupported event type arrives, THE SYSTEM SHALL respond 200 and ignore it.
4. WHEN the server starts without `APP_ID`, the App private key, or `WEBHOOK_SECRET` set, THE SYSTEM SHALL refuse to serve the webhook route.

### Requirement 2: Diff fetching and summarization

**User Story:** As the bot, I want the real diff for each event, so that stories are grounded in actual changes.

#### Acceptance Criteria

1. WHEN a `pull_request` event arrives, THE SYSTEM SHALL fetch the PR diff via Octokit.
2. WHEN a `push` event arrives, THE SYSTEM SHALL fetch the diff for the pushed commit(s) via Octokit.
3. WHEN building the change summary, THE SYSTEM SHALL cap the diff excerpt at 8,000 characters and list at most 20 files.
4. WHEN the diff is empty, THE SYSTEM SHALL produce a "quiet house" summary instead of failing.

### Requirement 3: Story generation

**User Story:** As a developer, I want each change narrated as a short horror story, so that history is fun to read.

#### Acceptance Criteria

1. WHEN a change summary is ready, THE SYSTEM SHALL send it to the Kiro agent with the horror prompt and strict JSON output schema from `PRD.md` §8.
2. WHEN the agent returns JSON, THE SYSTEM SHALL validate it against the schema (title ≤ 80 chars, story 150–250 words, `hauntedFiles` ⊆ files in the diff) before posting.
3. WHEN validation fails, THE SYSTEM SHALL log the failure without diff contents and SHALL NOT post a comment.
4. WHEN the same commit SHA is seen again, THE SYSTEM SHALL reuse the stored story instead of regenerating.

### Requirement 4: Comment posting

**User Story:** As a PR reviewer, I want the story on the PR, so that I can read it where the work happens.

#### Acceptance Criteria

1. WHEN a story is generated for a `pull_request` event, THE SYSTEM SHALL post it as a comment on that PR.
2. WHEN a story is generated for a `push` event, THE SYSTEM SHALL post it as a comment on the pushed commit (or on the open PR for that branch when one exists).
3. WHEN posting fails (e.g. token lacks permission), THE SYSTEM SHALL log the error and SHALL NOT retry more than twice.
4. WHEN audio narration is available, THE COMMENT SHALL include its link; otherwise it SHALL link the pre-generated sample reading.

### Requirement 5: Health and observability

**User Story:** As the maintainer, I want to know the bot is alive and what it did, so that I can debug it.

#### Acceptance Criteria

1. WHEN `GET /api/health` is called, THE SYSTEM SHALL return `{ "status": "ok", "version": "0.1.0" }`.
2. WHEN an event is processed, THE SYSTEM SHALL log event type, repo, delivery id, outcome, and latency — never secrets or diff contents.
