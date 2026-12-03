# 👻 Ghost Commit

> A bot that haunts your GitHub repo, turning every commit and pull request into a short AI-narrated horror story.

Install the app on a repository, and every push or pull request triggers a spooky AI narration of what changed — the diff becomes the plot, the author becomes the victim, and the repo itself becomes the haunted house.

A merge conflict is a ghost refusing to leave, a force-push is a séance gone wrong, and a green CI build is the one night the house stays quiet.

Built with **Kiro** for **Kiroween 2026** (Most Wicked category).

## How it works

```
GitHub webhook (push / pull_request)
        │  X-Hub-Signature-256
        ▼
api/webhook.ts ──► verify signature ──► enqueue ──► 200 OK
                        │
                        ▼
              fetch diff (Octokit) ──► Kiro agent ──► story JSON
                        │
                        ▼
              post PR/commit comment (+ audio link)
```

## Quick start

```bash
npm install
cp .env.example .env   # fill in APP_ID, PRIVATE_KEY_PATH and WEBHOOK_SECRET
npm run dev            # or: vercel dev
```

The Kiro agent is reached through `kiro-cli` by default, or through `KIRO_AGENT_URL`
when deployed (see `.env.example`).

Add a webhook on your repo pointing at the deployed URL (`/api/webhook`),
selecting `push` and `pull_request` events, with your webhook secret.

## Repo layout

```
.kiro/            # Kiro steering + specs (required at repo root for Kiroween)
api/              # Vercel entrypoints: webhook, health
src/              # webhook, diff, story, comment, audio, cache, worker
public/           # sample-reading.mp3 (placeholder drone, replace with a real narration)
tests/            # Vitest: signature check, diff summary, story schema
PRD.md            # Product Requirements Document v1
```

## Docs

- [PRD v1](PRD.md) — goals, requirements, milestones, submission checklist.

## License

MIT
