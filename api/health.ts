import type { VercelRequest, VercelResponse } from "@vercel/node";

/** GET /api/health — liveness check. */
export default function handler(_req: VercelRequest, res: VercelResponse) {
  return res.status(200).json({ status: "ok", version: "0.1.0" });
}
