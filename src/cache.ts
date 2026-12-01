import type { Story } from "./story.js";

/** In-memory commit-SHA cache + FIFO event queue (v1; no external store). */
const storyCache = new Map<string, Story>();
const queue: unknown[] = [];

export function hasStory(sha: string): boolean {
  return storyCache.has(sha);
}

export function getStory(sha: string): Story | undefined {
  return storyCache.get(sha);
}

export function putStory(sha: string, story: Story): void {
  storyCache.set(sha, story);
}

export function enqueue(event: unknown): void {
  queue.push(event);
}

export function dequeue(): unknown | undefined {
  return queue.shift();
}

export function queueLength(): number {
  return queue.length;
}
