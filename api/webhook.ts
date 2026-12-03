import type { VercelRequest, VercelResponse } from "@vercel/node";
import { waitUntil } from "@vercel/functions";
import { handleWebhook } from "../src/handler.js";

function readRawBody(req: VercelRequest): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer | string) => chunks.push(Buffer.from(c)));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** POST /api/webhook — GitHub webhook entrypoint. Parses the raw body; logic lives in src/handler.ts. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const body = req.method === "POST" ? await readRawBody(req) : Buffer.alloc(0);
  const out = handleWebhook({ method: req.method ?? "", headers: req.headers, body }, waitUntil);
  return res.status(out.status).json(out.body);
}
