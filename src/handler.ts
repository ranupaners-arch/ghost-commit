import { Octokit } from "octokit";
import { enqueue, hasStory } from "./cache.js";
import { createStoryGeneratorFromEnv } from "./story.js";
import { routeEvent, verifySignature } from "./webhook.js";
import { drainQueue } from "./worker.js";

export type WebhookRequest = {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
};

export type WebhookResponse = { status: number; body: Record<string, unknown> };

/** Runs background work after the response is sent (Vercel: waitUntil, VPS: track the promise). */
export type Schedule = (work: Promise<unknown>) => void;

function header(req: WebhookRequest, name: string): string {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/** Shared webhook logic for every runtime: verify, route, dedupe, enqueue, schedule the worker. */
export function handleWebhook(req: WebhookRequest, schedule: Schedule): WebhookResponse {
  if (req.method === "GET") return { status: 200, body: { status: "ok", version: "0.1.0" } };
  if (req.method !== "POST") return { status: 405, body: { error: "method not allowed" } };

  const secret = process.env.WEBHOOK_SECRET ?? "";
  const token = process.env.GITHUB_TOKEN ?? "";
  if (!secret || !token) return { status: 500, body: { error: "webhook not configured" } };

  if (!verifySignature(secret, req.body, header(req, "x-hub-signature-256"))) {
    return { status: 401, body: { error: "invalid signature" } };
  }

  const event = header(req, "x-github-event");
  const delivery = header(req, "x-github-delivery");
  const routed = routeEvent(event);
  if (routed === "ignored") return { status: 200, body: { status: "ignored", event } };

  let payload: unknown;
  try {
    payload = JSON.parse(req.body.toString("utf8"));
  } catch {
    return { status: 400, body: { error: "invalid JSON" } };
  }

  const p = payload as { pull_request?: { head?: { sha?: string } }; after?: string };
  const sha = p?.pull_request?.head?.sha ?? p?.after ?? "";
  if (sha && hasStory(sha)) return { status: 200, body: { status: "duplicate", event, delivery } };

  enqueue({ event: routed, delivery, payload });
  const publicUrl =
    process.env.PUBLIC_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  schedule(
    drainQueue({
      octokit: new Octokit({ auth: token }),
      generator: createStoryGeneratorFromEnv(),
      publicUrl,
    }),
  );
  return { status: 200, body: { status: "queued", event, delivery } };
}
