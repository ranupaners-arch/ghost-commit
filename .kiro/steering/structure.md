# Ghost Commit — Structure

```
ghost-commit/
├── .kiro/
│   ├── steering/        # product.md, tech.md, structure.md (this file)
│   └── specs/
│       └── ghost-commit/  # requirements.md, design.md, tasks.md
├── api/
│   └── webhook.ts       # Vercel serverless entrypoint: parse + verify only
├── src/
│   ├── webhook.ts       # signature verification + event routing
│   ├── diff.ts          # diff fetch (Octokit) + budgeted summary
│   ├── story.ts         # Kiro agent call + story JSON validation
│   ├── comment.ts       # PR/commit comment posting
│   ├── audio.ts         # TTS narration (v1: pre-generated sample fallback)
│   └── cache.ts         # commit-SHA cache + event queue
├── tests/
│   ├── webhook.test.ts
│   ├── diff.test.ts
│   └── story-schema.test.ts
├── public/
│   └── sample-reading.mp3
├── PRD.md
├── README.md
├── LICENSE
├── package.json
├── tsconfig.json
└── vercel.json
```

## Rules

- `api/` holds only thin entrypoints; all logic lives in `src/`.
- `src/story.ts` is the only module that talks to the Kiro agent.
- `src/cache.ts` is the only module that remembers commit SHAs.
- Tests mirror the module they cover (`tests/<module>.test.ts`).
- Nothing outside `public/` is ever served statically.
