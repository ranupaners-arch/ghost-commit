# Ghost Commit — Product Requirements Document v1

**Hackathon:** Kiroween 2026 (Devpost) — "Build something wicked and git commit to the darkness."
**Category:** Most Wicked
**Team:** Solo — Ranupane Rimba Argana (@ranupaners-arch)
**Status:** v1 — 1 Dec 2026
**Submission deadline:** Fri 4 Dec 2026, 12:00 PT (Sat 5 Dec 2026, 03:00 WIB)
**Devpost draft:** https://devpost.com/submit-to/31667-kiroween-2026/manage/submissions/1315565-ghost-commit/project_details/edit
**Repo:** https://github.com/ranupaners-arch/ghost-commit

---

## 1. Overview

Ghost Commit is a GitHub bot that turns boring commit history into short horror stories. Install the app on a repository, and every push or pull request triggers a spooky AI narration of what changed — the diff becomes the plot, the author becomes the victim, and the repo itself becomes the haunted house.

The tone is playful and macabre: a merge conflict is a ghost refusing to leave, a force-push is a séance gone wrong, and a green CI build is the one night the house stays quiet. Developers can read the story on the PR, share it as a post, or listen to it as audio.

The goal is to make the daily grind of version control fun again and to show how a small amount of context — a diff, a commit message, a file list — is enough for an AI agent to build a memorable narrative.

## 2. Problem

- Commit history is unreadable: long diffs, cryptic messages, no narrative.
- PR reviews are a chore; reviewers skim or skip context.
- Existing GitHub bots report facts (CI status, coverage) but never make the history *memorable*.

## 3. Goals (v1)

1. A working bot that comments a horror story on a PR within ~60 seconds of a push / PR event.
2. Stories are grounded in the real diff (files, hunks, author, commit messages) — no invented file names or fake changes.
3. One-click install on any public repo via a GitHub webhook (no GitHub App marketplace listing in v1).
4. A demo that shows the full loop: sample PR → generated story → audio reading.
5. A Devpost submission that is complete: public repo with `/.kiro` at root, try-it-out link, demo video, images.

## 4. Non-goals (v1)

- GitHub App marketplace listing and OAuth install flow.
- A dashboard / multi-repo management UI.
- Private-repo support beyond what a manual webhook allows.
- Long-form stories, multi-chapter sagas, or per-user personalization.
- Automatic merging, code changes, or any write access beyond PR comments.

## 5. Users

- **Primary:** developers who want a fun layer on top of their repo's history (hackathon judges, open-source maintainers, small teams).
- **Secondary:** anyone who receives the story — PR reviewers and repo visitors who read the comment.

## 6. User experience

1. Maintainer adds a webhook on their repo pointing at the deployed Ghost Commit URL, selecting `push` and `pull_request` events, with a webhook secret.
2. A developer pushes a commit or opens a PR.
3. Ghost Commit fetches the diff, asks the Kiro agent to narrate it, and posts the story as a PR comment (for pushes to an open PR branch, it comments on the PR; for direct pushes, it comments on the commit).
4. The comment contains: a title, the story (150–250 words), and a link to listen to the audio narration.
5. The maintainer can share the story as a post or replay the audio.

## 7. Functional requirements

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-1 | `POST /api/webhook` receives GitHub `push` and `pull_request` events and responds 200 quickly (processing is async). | Must |
| FR-2 | Verify the `X-Hub-Signature-256` header against the configured webhook secret; reject invalid signatures with 401 and log nothing sensitive. | Must |
| FR-3 | Fetch the changed files and diff for the event through the GitHub REST API (Octokit), truncated to a safe budget (max ~8,000 chars of diff). | Must |
| FR-4 | Build a change summary (repo, branch, author, commit messages, file list, diff excerpt) and send it to the Kiro agent with a horror-story prompt and a strict JSON output schema. | Must |
| FR-5 | Post the generated story as a comment on the PR (or on the commit for direct pushes) via the GitHub API. | Must |
| FR-6 | Cache by commit SHA: a repeated webhook delivery for the same commit must not regenerate the story; return the stored story instead. | Must |
| FR-7 | Queue event processing so a burst of pushes does not drop events or exceed rate limits. | Must |
| FR-8 | Story output follows the JSON schema in §8, is 150–250 words, and never invents file names, authors, or changes not present in the diff. | Must |
| FR-9 | Audio narration: generate an audio reading of the story (TTS) and link it from the PR comment. If TTS is unavailable, the comment links to a pre-generated sample reading instead. | Should |
| FR-10 | Structured logging (event type, repo, delivery id, outcome, latency) with no secrets, tokens, or diff contents in logs. | Should |
| FR-11 | Health endpoint `GET /api/health` returning status and version. | Should |

## 8. Story output schema

The Kiro agent must return exactly this JSON (no extra fields, no markdown fences):

```json
{
  "title": "string, max 80 chars, spooky but readable",
  "story": "string, 150-250 words, second-person or third-person horror narration grounded in the diff",
  "mood": "one of: haunted | cursed | restless | quiet-night",
  "victim": "the commit author login, as given in the input",
  "hauntedFiles": ["up to 3 file paths taken verbatim from the diff, never invented"],
  "audioText": "string, the story rewritten for spoken narration, max 120 words"
}
```

Horror prompt rules (enforced by the prompt, checked by a validator before posting):
- The diff is the plot. Every named file, function, or change must come from the input.
- A merge conflict is a ghost refusing to leave; a force-push is a séance gone wrong; a green CI build is the one night the house stays quiet.
- Playful and macabre, never gory, never threatening a real person.
- If the diff is empty or unreadable, the story says the house was quiet — it never invents a haunting.

## 9. Tech stack

- **Language:** TypeScript (strict), Node.js 20.
- **Runtime:** Vercel Functions (serverless, `api/webhook.ts` entrypoint). Queue/cache: in-memory for v1, backed by Vercel KV only if time allows.
- **GitHub API:** Octokit (`octokit` package).
- **AI narration:** Kiro agent, driven from the repo's `/.kiro` specs and steering files. Story generation is isolated behind a `StoryGenerator` interface so the agent call can be swapped without touching the webhook flow.
- **Audio:** TTS provider (to be wired in v1 if time allows; otherwise a pre-generated sample audio file shipped in `public/`).
- **Tests:** Vitest for the webhook signature check, the diff summarizer, and the story-schema validator.

## 10. Architecture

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
              summarize change (budgeted)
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

## 11. Repo layout

```
ghost-commit/
├── .kiro/
│   ├── steering/
│   │   ├── product.md        # what Ghost Commit is, tone rules
│   │   ├── tech.md           # stack, commands, conventions
│   │   └── structure.md      # where things live
│   └── specs/
│       └── ghost-commit/
│           ├── requirements.md
│           ├── design.md
│           └── tasks.md
├── api/
│   └── webhook.ts            # Vercel serverless entrypoint
├── src/
│   ├── webhook.ts            # signature verification + event routing
│   ├── diff.ts               # diff fetch + budgeted summary
│   ├── story.ts              # Kiro agent call + schema validation
│   ├── comment.ts            # PR/commit comment posting
│   ├── audio.ts              # TTS narration (v1: sample fallback)
│   └── cache.ts              # commit-SHA cache + queue
├── tests/
│   ├── webhook.test.ts
│   ├── diff.test.ts
│   └── story-schema.test.ts
├── public/
│   └── sample-reading.mp3    # pre-generated sample narration
├── PRD.md                    # this document
├── README.md
├── LICENSE                   # MIT
├── package.json
├── tsconfig.json
└── vercel.json
```

## 12. Security & privacy

- Webhook secret and GitHub token live only in environment variables, never in the repo.
- The bot only reads diffs and writes PR/commit comments; it never pushes code or changes repo settings.
- No diff contents in logs; no user data stored beyond the commit-SHA → story cache.
- Secrets are validated at startup; the server refuses to start a webhook route without them.

## 13. Milestones (1–4 Dec 2026)

| Day | Deliverable |
|-----|-------------|
| Mon 1 Dec | Repo created, `/.kiro` steering + spec written, webhook skeleton + signature check. |
| Tue 2 Dec | End-to-end loop works on a test repo: push → diff → story → PR comment. |
| Wed 3 Dec | Polish, audio sample, demo video recorded (sample PR + story + audio), screenshots, Devpost fields filled (Project details, Additional info, gallery). |
| Thu 4 Dec | Final test, submit on Devpost in the morning (buffer before the 12:00 PT deadline). |

## 14. Devpost submission checklist

- [ ] Public repo with `/.kiro` folder at the repository root.
- [ ] GitHub repository URL in Additional info.
- [ ] Try-it-out link: deployed webhook URL + one sample PR showing a generated story.
- [ ] Demo video (max 3 min): install → push → story comment → audio.
- [ ] Gallery images: at least 1 screenshot of a story comment.
- [ ] Project details, Additional info, and Review & submit steps complete.
- [ ] Kiro credits redeemed before Fri 4 Dec 2026 (code from credits@devpost.com).

## 15. Acceptance criteria (v1 done)

1. A push to the test repo produces a horror-story PR comment within 60 seconds.
2. The story names only files/authors present in the actual diff (checked by the schema validator test).
3. A duplicate webhook delivery for the same commit SHA does not create a second comment.
4. An invalid webhook signature is rejected with 401.
5. `/.kiro` exists at the repo root; the repo is public with an MIT license.
6. Devpost draft is submitted before the deadline.

## 16. Risks & mitigations

| Risk | Mitigation |
|------|------------|
| Kiro agent call is slow / fails mid-demo | Cache stories per SHA; demo uses a pre-generated story + audio as backup. |
| GitHub webhook deliveries get lost | Idempotency via SHA cache; log every delivery id. |
| Story hallucinates files | Strict schema + validator test; prompt forbids invented names. |
| Only 3 days to build | MVP scope only; audio and queue are the first things to cut, never the comment loop. |
| Kiro credits run out | Credits (4,000) were approved 28 Nov; redeem the emailed code before 4 Dec. |

## 17. Out of scope (future)

- GitHub App marketplace listing, OAuth install flow, dashboard.
- Multi-language narration, per-repo tone settings.
- Story threads / saga mode across many commits.
