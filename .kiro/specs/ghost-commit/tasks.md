# Tasks — Ghost Commit (Kiroween 2026)

Target: submit before Fri 4 Dec 2026, 12:00 PT (Sat 5 Dec 2026, 03:00 WIB).

## Day 1 — Mon 1 Dec: skeleton

- [ ] 1.1 Project setup: `package.json`, `tsconfig.json`, `vercel.json`, `.env.example`, `.gitignore`, MIT `LICENSE`.
- [ ] 1.2 Webhook signature verification (`src/webhook.ts`) + test in `tests/webhook.test.ts`.
- [ ] 1.3 Vercel entrypoint `api/webhook.ts` (parse raw body, verify, enqueue, 200 OK) + `GET /api/health`.
- [ ] 1.4 `src/cache.ts`: in-memory SHA cache + FIFO queue.

## Day 2 — Tue 2 Dec: end-to-end loop

- [ ] 2.1 `src/diff.ts`: fetch PR/push diffs via Octokit + budgeted summary (`tests/diff.test.ts`).
- [ ] 2.2 `src/story.ts`: `StoryGenerator` interface + Kiro agent call + schema validator (`tests/story-schema.test.ts`).
- [ ] 2.3 `src/comment.ts`: post story as PR/commit comment (retry max 2×).
- [ ] 2.4 Manual end-to-end test on a test repo: push → story comment within 60 seconds; duplicate delivery creates no second comment.

## Day 3 — Wed 3 Dec: polish + submission assets

- [ ] 3.1 `src/audio.ts`: audio link in comments (pre-generated sample fallback in `public/sample-reading.mp3`).
- [ ] 3.2 Record the demo video: install → push → story comment → audio (max 3 min).
- [ ] 3.3 Screenshots for the Devpost gallery (at least 1 story comment).
- [ ] 3.4 Fill Devpost: Project details, Additional info (repo URL, try-it-out link), gallery.
- [ ] 3.5 Redeem the 4,000 Kiro credits code (from credits@devpost.com) if not done yet.

## Day 4 — Thu 4 Dec: submit

- [ ] 4.1 Final test on the test repo + `npm run typecheck` + `npm test` green.
- [ ] 4.2 Submit on Devpost in the morning (buffer before the 12:00 PT deadline).
