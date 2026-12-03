# Ghost Commit — Tech

## Stack

- TypeScript (strict), Node.js 20, ESM (`"type": "module"`).
- Vercel Functions: entrypoint `api/webhook.ts`, max duration 60s.
- GitHub API via `octokit`.
- Tests with Vitest (`npm test`).
- AI narration via the Kiro agent, isolated behind the `StoryGenerator` interface in `src/story.ts`.

## Commands

- `npm install` — install dependencies.
- `npm run typecheck` — `tsc --noEmit`.
- `npm test` — run Vitest once.
- `npm run build` — compile to `dist/`.
- `npm run dev` — `vercel dev` for local webhook testing.

## Conventions

- Strict TypeScript everywhere; no `any` without a comment explaining why.
- Never hardcode secrets: `APP_ID`, `PRIVATE_KEY` (or `PRIVATE_KEY_PATH`), `WEBHOOK_SECRET`, and `PUBLIC_URL` come from environment variables only.
- Validate the story JSON against the schema in `PRD.md` §8 before posting; reject and log (without diff contents) on failure.
- Keep handlers thin: `api/webhook.ts` only parses and verifies, `src/*` holds the logic.
- Every new behavior gets a test in `tests/` first when the schedule allows; signature verification and the story schema validator always have tests.
