import { describe, expect, it } from "vitest";
import { validateStory } from "../src/story.js";
import type { ChangeSummary } from "../src/diff.js";

const summary: ChangeSummary = {
  repo: "owner/repo",
  branch: "main",
  author: "alice",
  messages: ["fix the haunted login"],
  files: ["src/auth.ts", "src/login.ts"],
  excerpt: "--- src/auth.ts\n+ if (ghost) scream();",
  quiet: false,
};

const goodStory = {
  title: "The Login That Would Not Die",
  story: Array(180).fill("spooky").join(" "),
  mood: "haunted",
  victim: "alice",
  hauntedFiles: ["src/auth.ts"],
  audioText: Array(50).fill("spooky").join(" "),
};

describe("validateStory", () => {
  it("accepts a valid story", () => {
    expect(validateStory(goodStory, summary)).toEqual([]);
  });

  it("rejects a haunted file that is not in the diff", () => {
    const problems = validateStory(
      { ...goodStory, hauntedFiles: ["src/invented.ts"] },
      summary,
    );
    expect(problems.some((p) => p.includes("not in the diff"))).toBe(true);
  });

  it("rejects a story outside 150-250 words and a bad mood", () => {
    const problems = validateStory(
      { ...goodStory, story: "too short", mood: "silly" },
      summary,
    );
    expect(problems.length).toBeGreaterThanOrEqual(2);
  });
});

describe("validateStory strictness", () => {
  it("rejects extra keys and a victim that is not the author", () => {
    const problems = validateStory({ ...goodStory, extra: 1, victim: "mallory" }, summary);
    expect(problems.some((p) => p.includes("unexpected keys"))).toBe(true);
    expect(problems.some((p) => p.includes("victim"))).toBe(true);
  });
});
