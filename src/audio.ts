import type { Story } from "./story.js";

/**
 * Audio narration URL for a story.
 *
 * v1: returns the pre-generated sample reading shipped in public/ unless a
 * TTS provider is configured (see PRD §7). Wiring a live TTS provider is a
 * Day 3 stretch goal — the comment loop must never depend on it.
 */
export function getAudioUrl(_story: Story, publicUrl: string): string {
  const base = publicUrl.replace(/\/$/, "");
  return `${base}/sample-reading.mp3`;
}
