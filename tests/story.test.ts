import { describe, expect, it, vi } from "vitest";
import type { ChangeSummary } from "../src/diff.js";
import {
  KiroStoryGenerator,
  StoryGenerationError,
  buildPrompt,
  extractJson,
  quietStory,
  validateStory,
} from "../src/story.js";

const summary: ChangeSummary = {
  repo: "owner/repo",
  branch: "main",
  author: "alice",
  messages: ["fix the haunted login"],
  files: ["src/auth.ts"],
  excerpt: "--- src/auth.ts\n+ if (ghost) scream();",
  quiet: false,
};

const good = {
  title: "The Login That Would Not Die",
  story: Array(180).fill("spooky").join(" "),
  mood: "haunted",
  victim: "alice",
  hauntedFiles: ["src/auth.ts"],
  audioText: Array(50).fill("spooky").join(" "),
};

describe("extractJson", () => {
  it("parses fenced output with surrounding noise", () => {
    const raw = "\u001b[32mhere\u001b[0m\n```json\n" + JSON.stringify(good) + "\n```\n";
    expect(extractJson(raw)).toEqual(good);
  });
  it("throws when there is no JSON", () => {
    expect(() => extractJson("nothing here")).toThrow(StoryGenerationError);
  });
});

describe("quietStory", () => {
  it("passes the validator and names no files", () => {
    const quiet = { ...summary, files: [], excerpt: "", quiet: true };
    const story = quietStory(quiet);
    expect(validateStory(story, quiet)).toEqual([]);
    expect(story.hauntedFiles).toEqual([]);
    expect(story.mood).toBe("quiet-night");
  });
});

describe("KiroStoryGenerator", () => {
  it("returns a valid story from the agent", async () => {
    const run = vi.fn().mockResolvedValue(JSON.stringify(good));
    await expect(new KiroStoryGenerator(run).generate(summary)).resolves.toEqual(good);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("retries once with the problems and then succeeds", async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce(JSON.stringify({ ...good, hauntedFiles: ["src/invented.ts"] }))
      .mockResolvedValueOnce(JSON.stringify(good));
    await new KiroStoryGenerator(run).generate(summary);
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][0]).toContain("not in the diff");
  });

  it("fails after the attempts are used up", async () => {
    const run = vi.fn().mockResolvedValue("not json");
    await expect(new KiroStoryGenerator(run).generate(summary)).rejects.toBeInstanceOf(
      StoryGenerationError,
    );
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("skips the agent for a quiet diff", async () => {
    const run = vi.fn();
    const quiet = { ...summary, files: [], excerpt: "", quiet: true };
    const story = await new KiroStoryGenerator(run).generate(quiet);
    expect(story.mood).toBe("quiet-night");
    expect(run).not.toHaveBeenCalled();
  });
});

describe("buildPrompt", () => {
  it("embeds the schema and the change as data", () => {
    const prompt = buildPrompt(summary);
    expect(prompt).toContain("hauntedFiles");
    expect(prompt).toContain("<change>");
    expect(prompt).toContain("src/auth.ts");
  });
});
