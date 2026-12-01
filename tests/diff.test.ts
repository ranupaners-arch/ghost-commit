import { describe, expect, it } from "vitest";
import { MAX_DIFF_CHARS, MAX_FILES, summarizeDiff } from "../src/diff.js";

describe("summarizeDiff", () => {
  it("caps files and diff characters", () => {
    const files = Array.from({ length: 30 }, (_, i) => ({
      filename: `src/file${i}.ts`,
      patch: "x".repeat(1000),
    }));
    const summary = summarizeDiff("owner/repo", "main", "alice", ["fix bug"], files);
    expect(summary.files.length).toBe(MAX_FILES);
    expect(summary.excerpt.length).toBeLessThanOrEqual(MAX_DIFF_CHARS + 25);
    expect(summary.quiet).toBe(false);
  });

  it("marks an empty diff as a quiet house", () => {
    const summary = summarizeDiff("owner/repo", "main", "alice", ["empty"], []);
    expect(summary.quiet).toBe(true);
    expect(summary.files).toEqual([]);
  });
});
