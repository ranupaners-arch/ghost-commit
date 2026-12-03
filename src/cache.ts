import type { Story } from "./story.js";

export type QueuedEvent = {
  event: "push" | "pull_request";
  delivery: string;
  payload: unknown;
};

/** In-memory commit-SHA cache + FIFO event queue (v1; no external store). */
const storyCache = new Map<string, Story>();
const inFlight = new Set<string>();
const queue: QueuedEvent[] = [];

export function hasStory(sha: string): boolean {
  return storyCache.has(sha);
}

export function getStory(sha: string): Story | undefined {
  return storyCache.get(sha);
}

export function putStory(sha: string, story: Story): void {
  storyCache.set(sha, story);
}

/** Reserve a SHA for processing. Returns false when it is already cached or being processed. */
export function claim(sha: string): boolean {
  if (storyCache.has(sha) || inFlight.has(sha)) return false;
  inFlight.add(sha);
  return true;
}

/** Release a reservation made by claim(), e.g. after a failure so a redelivery can retry. */
export function release(sha: string): void {
  inFlight.delete(sha);
}

export function enqueue(event: QueuedEvent): void {
  queue.push(event);
}

export function dequeue(): QueuedEvent | undefined {
  return queue.shift();
}

export function queueLength(): number {
  return queue.length;
}
