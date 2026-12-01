import type { ChangeSummary } from "./diff.js";

export type Story = {
  title: string;
  story: string;
  mood: "haunted" | "cursed" | "restless" | "quiet-night";
  victim: string;
  hauntedFiles: string[];
  audioText: string;
};

const MOODS = ["haunted", "cursed", "restless", "quiet-night"] as const;

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Validate a generated story against the PRD §8 schema and the real diff.
 * Returns a list of problems; an empty list means the story is safe to post.
 */
export function validateStory(story: unknown, summary: ChangeSummary): string[] {
  const problems: string[] = [];
  if (typeof story !== "object" || story === null) {
    return ["story is not an object"];
  }
  const s = story as Record<string, unknown>;
  if (typeof s.title !== "string" || s.title.length === 0 || s.title.length > 80) {
    problems.push("title must be a string of 1-80 characters");
  }
  if (typeof s.story !== "string") {
    problems.push("story must be a string");
  } else {
    const words = countWords(s.story);
    if (words < 150 || words > 250) {
      problems.push(`story must be 150-250 words (got ${words})`);
    }
  }
  if (typeof s.mood !== "string" || !(MOODS as readonly string[]).includes(s.mood)) {
    problems.push(`mood must be one of: ${MOODS.join(", ")}`);
  }
  if (typeof s.victim !== "string" || s.victim.length === 0) {
    problems.push("victim must be a non-empty string");
  }
  if (!Array.isArray(s.hauntedFiles)) {
    problems.push("hauntedFiles must be an array");
  } else {
    for (const f of s.hauntedFiles) {
      if (typeof f !== "string" || !summary.files.includes(f)) {
        problems.push(`hauntedFiles contains a file not in the diff: ${String(f)}`);
      }
    }
    if (s.hauntedFiles.length > 3) {
      problems.push("hauntedFiles must list at most 3 files");
    }
  }
  if (typeof s.audioText !== "string" || countWords(s.audioText) > 120) {
    problems.push("audioText must be a string of at most 120 words");
  }
  return problems;
}

export interface StoryGenerator {
  generate(summary: ChangeSummary): Promise<Story>;
}

/**
 * Story generation through the Kiro agent.
 *
 * TODO (Day 2): wire this to the Kiro agent call. The agent receives the
 * change summary plus the horror prompt and strict JSON schema from PRD §8,
 * and must return exactly the Story JSON — no markdown fences, no extra keys.
 * Keep this behind the interface so the webhook flow never depends on the
 * agent transport.
 */
export class KiroStoryGenerator implements StoryGenerator {
  async generate(_summary: ChangeSummary): Promise<Story> {
    throw new Error("KiroStoryGenerator not implemented yet — see tasks.md Day 2");
  }
}

/** Render a validated story as a Markdown PR/commit comment. */
export function renderComment(story: Story, audioUrl: string): string {
  return [
    `## 👻 ${story.title}`,
    ``,
    `*The house was ${story.mood}. The victim: @${story.victim}.*`,
    ``,
    story.story,
    ``,
    `🔊 [Listen to the narration](${audioUrl})`,
    ``,
    `<sub>Haunted files: ${story.hauntedFiles.map((f) => `\`${f}\``).join(", ") || "none — the house was quiet"}. Told by Ghost Commit.</sub>`,
  ].join("\n");
}
