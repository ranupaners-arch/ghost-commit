import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verify GitHub's X-Hub-Signature-256 header against the webhook secret.
 * Returns false when the secret or the header is missing.
 */
export function verifySignature(
  secret: string,
  payload: Buffer,
  signatureHeader: string | null | undefined,
): boolean {
  if (!secret || !signatureHeader) return false;
  const expected = `sha256=${createHmac("sha256", secret).update(payload).digest("hex")}`;
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export type GitHubEvent = "push" | "pull_request" | string;

/** Route an incoming event to the right flow. Returns "ignored" for unsupported events. */
export function routeEvent(event: GitHubEvent): "push" | "pull_request" | "ignored" {
  if (event === "push") return "push";
  if (event === "pull_request") return "pull_request";
  return "ignored";
}
