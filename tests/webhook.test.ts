import { describe, expect, it } from "vitest";
import { routeEvent, verifySignature } from "../src/webhook.js";
import { createHmac } from "node:crypto";

const SECRET = "test-secret";

function sign(payload: Buffer): string {
  return `sha256=${createHmac("sha256", SECRET).update(payload).digest("hex")}`;
}

describe("verifySignature", () => {
  it("accepts a valid signature", () => {
    const payload = Buffer.from('{"hello":"world"}');
    expect(verifySignature(SECRET, payload, sign(payload))).toBe(true);
  });

  it("rejects a wrong signature", () => {
    const payload = Buffer.from('{"hello":"world"}');
    expect(verifySignature(SECRET, payload, "sha256=deadbeef")).toBe(false);
  });

  it("rejects a missing signature or secret", () => {
    const payload = Buffer.from("{}");
    expect(verifySignature(SECRET, payload, null)).toBe(false);
    expect(verifySignature("", payload, sign(payload))).toBe(false);
  });
});

describe("routeEvent", () => {
  it("routes push and pull_request, ignores the rest", () => {
    expect(routeEvent("push")).toBe("push");
    expect(routeEvent("pull_request")).toBe("pull_request");
    expect(routeEvent("ping")).toBe("ignored");
  });
});
