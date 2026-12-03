import type { VercelRequest, VercelResponse } from "@vercel/node";
import { Octokit } from "octokit";
import { waitUntil } from "@vercel/functions";
import { enqueue, hasStory } from "../src/cache.js";
import { createStoryGeneratorFromEnv } from "../src/story.js";
import { drainQueue } from "../src/worker.js";
import { routeEvent, verifySignature } from "../src/webhook.js";

function readRawBody(req: VercelRequest): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer | string) => chunks.push(Buffer.from(c)));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/**
 * POST /api/webhook — GitHub webhook entrypoint.
 * Verifies the signature, enqueues the event, answers 200 fast.
 * Full processing (diff -> story -> comment) runs from the queue after the response.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === "GET") {
    return res.status(200).json({ status: "ok", version: "0.1.0" });
  }
  if (req.method !== "POST") {
    return res.status(405).json({ error: "method not allowed" });
  }

  const secret = process.env.WEBHOOK_SECRET ?? "";
  const token = process.env.GITHUB_TOKEN ?? "";
  if (!secret || !token) {
    return res.status(500).json({ error: "webhook not configured" });
  }

  const rawBody = await readRawBody(req);
  const signature = req.headers["x-hub-signature-256"];
  if (!verifySignature(secret, rawBody, Array.isArray(signature) ? signature[0] : signature)) {
    return res.status(401).json({ error: "invalid signature" });
  }

  const eventHeader = req.headers["x-github-event"];
  const event = Array.isArray(eventHeader) ? (eventHeader[0] ?? "") : (eventHeader ?? "");
  const delivery = req.headers["x-github-delivery"] ?? "";
  const routed = routeEvent(event);
  if (routed === "ignored") {
    return res.status(200).json({ status: "ignored", event });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return res.status(400).json({ error: "invalid JSON" });
  }

  const sha =
    (payload as { pull_request?: { head?: { sha?: string } }; after?: string })?.pull_request
      ?.head?.sha ??
    (payload as { after?: string })?.after ??
    "";
  if (sha && hasStory(sha)) {
    return res.status(200).json({ status: "duplicate", event, delivery });
  }

  enqueue({ event: routed, delivery: Array.isArray(delivery) ? (delivery[0] ?? "") : delivery, payload });
  const publicUrl =
    process.env.PUBLIC_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  // Answer now; the diff -> story -> comment work continues after the response.
  waitUntil(
    drainQueue({
      octokit: new Octokit({ auth: token }),
      generator: createStoryGeneratorFromEnv(),
      publicUrl,
    }),
  );
  return res.status(200).json({ status: "queued", event, delivery });
}
