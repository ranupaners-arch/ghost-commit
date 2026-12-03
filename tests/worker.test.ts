import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Octokit } from "octokit";
import { drainQueue, extractContext, processEvent } from "../src/worker.js";
import { enqueue, getStory, hasStory, queueLength } from "../src/cache.js";
import type { Story, StoryGenerator } from "../src/story.js";

const story: Story = {
  title: "t",
  story: Array(180).fill("boo").join(" "),
  mood: "haunted",
  victim: "alice",
  hauntedFiles: ["src/a.ts"],
  audioText: "boo",
};

function pushPayload(after: string, extra: Record<string, unknown> = {}) {
  return {
    ref: "refs/heads/main",
    before: "1".repeat(40),
    after,
    repository: { full_name: "o/r" },
    installation: { id: 42 },
    sender: { login: "alice", type: "User" },
    commits: [{ message: "fix a\n\nbody" }],
    ...extra,
  };
}

function prPayload(sha: string, action = "opened") {
  return {
    action,
    number: 7,
    repository: { full_name: "o/r" },
    installation: { id: 42 },
    sender: { login: "alice", type: "User" },
    pull_request: { number: 7, title: "Add a", user: { login: "alice" }, head: { sha, ref: "feat" } },
  };
}

function fakeOctokit() {
  const createComment = vi.fn().mockResolvedValue({});
  const createCommitComment = vi.fn().mockResolvedValue({});
  const octokit = {
    rest: {
      pulls: { listFiles: vi.fn().mockResolvedValue({ data: [{ filename: "src/a.ts", patch: "+x" }] }) },
      repos: {
        compareCommits: vi.fn().mockResolvedValue({ data: { files: [{ filename: "src/a.ts", patch: "+x" }] } }),
        getCommit: vi.fn().mockResolvedValue({ data: { files: [{ filename: "src/a.ts", patch: "+x" }] } }),
        createCommitComment,
      },
      issues: { createComment },
    },
  } as unknown as Octokit;
  return { octokit, createComment, createCommitComment };
}

const quietLog = () => {};

describe("extractContext", () => {
  it("reads a push", () => {
    const ctx = extractContext("push", pushPayload("a".repeat(40)));
    expect(ctx).toMatchObject({ owner: "o", repo: "r", branch: "main", author: "alice", messages: ["fix a"] });
    expect(ctx?.base).toBe("1".repeat(40));
  });
  it("skips deleted branches and zero SHAs", () => {
    expect(extractContext("push", pushPayload("0".repeat(40)))).toBeNull();
    expect(extractContext("push", pushPayload("a".repeat(40), { deleted: true }))).toBeNull();
  });
  it("omits base for a new branch", () => {
    expect(extractContext("push", pushPayload("a".repeat(40), { before: "0".repeat(40) }))?.base).toBeUndefined();
  });
  it("reads a PR and skips irrelevant actions", () => {
    expect(extractContext("pull_request", prPayload("b".repeat(40)))?.prNumber).toBe(7);
    expect(extractContext("pull_request", prPayload("b".repeat(40), "closed"))).toBeNull();
  });
  it("skips bots and payloads without an installation", () => {
    const bot = pushPayload("a".repeat(40), { sender: { login: "dependabot[bot]", type: "Bot" } });
    expect(extractContext("push", bot)).toBeNull();
    expect(extractContext("push", pushPayload("a".repeat(40), { installation: undefined }))).toBeNull();
  });
  it("returns null for malformed payloads", () => {
    expect(extractContext("push", null)).toBeNull();
    expect(extractContext("pull_request", {})).toBeNull();
  });
});

describe("processEvent", () => {
  let generator: StoryGenerator;
  beforeEach(() => {
    generator = { generate: vi.fn().mockResolvedValue(story) };
  });

  it("posts a commit comment for a push and never twice for the same SHA", async () => {
    const { octokit, createCommitComment } = fakeOctokit();
    const deps = { getOctokit: async () => octokit, generator, publicUrl: "https://x.test", log: quietLog };
    const sha = "c".repeat(40);
    const item = { event: "push" as const, delivery: "d1", payload: pushPayload(sha) };
    expect(await processEvent(deps, item)).toBe("posted");
    expect(hasStory(sha)).toBe(true);
    expect(getStory(sha)).toEqual(story);
    expect(await processEvent(deps, { ...item, delivery: "d2" })).toBe("duplicate");
    expect(createCommitComment).toHaveBeenCalledTimes(1);
    expect(generator.generate).toHaveBeenCalledTimes(1);
  });

  it("posts a PR comment with the audio link", async () => {
    const { octokit, createComment } = fakeOctokit();
    const deps = { getOctokit: async () => octokit, generator, publicUrl: "https://x.test/", log: quietLog };
    const item = { event: "pull_request" as const, delivery: "d", payload: prPayload("d".repeat(40)) };
    expect(await processEvent(deps, item)).toBe("posted");
    const body = createComment.mock.calls[0][0].body as string;
    expect(body).toContain("https://x.test/sample-reading.mp3");
  });

  it("posts nothing when the story is invalid", async () => {
    const { octokit, createCommitComment } = fakeOctokit();
    generator = { generate: vi.fn().mockResolvedValue({ ...story, hauntedFiles: ["src/invented.ts"] }) };
    const sha = "e".repeat(40);
    const out = await processEvent(
      { getOctokit: async () => octokit, generator, publicUrl: "", log: quietLog },
      { event: "push", delivery: "d", payload: pushPayload(sha) },
    );
    expect(out).toBe("invalid-story");
    expect(createCommitComment).not.toHaveBeenCalled();
    expect(hasStory(sha)).toBe(false);
  });

  it("releases the SHA after an error so a redelivery can retry", async () => {
    const { octokit } = fakeOctokit();
    generator = { generate: vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue(story) };
    const deps = { getOctokit: async () => octokit, generator, publicUrl: "", log: quietLog };
    const item = { event: "push" as const, delivery: "d", payload: pushPayload("f".repeat(40)) };
    expect(await processEvent(deps, item)).toBe("error");
    expect(await processEvent(deps, item)).toBe("posted");
  });

  it("does not log diff contents", async () => {
    const { octokit } = fakeOctokit();
    const log = vi.fn();
    await processEvent(
      { getOctokit: async () => octokit, generator, publicUrl: "", log },
      { event: "push", delivery: "d", payload: pushPayload("9".repeat(40)) },
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain("+x");
  });
});

describe("rate limit", () => {
  it("stops generating once the installation budget is spent", async () => {
    process.env.DAILY_LIMIT = "1";
    const { octokit } = fakeOctokit();
    const generator = { generate: vi.fn().mockResolvedValue(story) };
    const deps = { getOctokit: async () => octokit, generator, publicUrl: "", log: quietLog };
    const mk = (sha: string) => ({
      event: "push" as const,
      delivery: "d",
      payload: pushPayload(sha, { installation: { id: 999 } }),
    });
    expect(await processEvent(deps, mk("2".repeat(40)))).toBe("posted");
    expect(await processEvent(deps, mk("3".repeat(40)))).toBe("rate-limited");
    expect(generator.generate).toHaveBeenCalledTimes(1);
    delete process.env.DAILY_LIMIT;
  });
});

describe("drainQueue", () => {
  it("processes every queued event", async () => {
    const { octokit } = fakeOctokit();
    const generator = { generate: vi.fn().mockResolvedValue(story) };
    enqueue({ event: "push", delivery: "1", payload: pushPayload("7".repeat(40)) });
    enqueue({ event: "push", delivery: "2", payload: pushPayload("8".repeat(40)) });
    await drainQueue({ getOctokit: async () => octokit, generator, publicUrl: "", log: quietLog });
    expect(queueLength()).toBe(0);
    expect(generator.generate).toHaveBeenCalledTimes(2);
  });
});
