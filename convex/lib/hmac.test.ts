import { describe, expect, it } from "vitest";
import { signWebhookPayload, verifyWebhookSignature } from "./hmac";

describe("HMAC webhook signing & verification", () => {
  const secret = "test_super_secret_hmac_key";
  const payload = JSON.stringify({
    eventType: "borrow_request.created",
    loanId: "loan_123",
    toolName: "Cordless Drill",
  });

  it("verifies a valid signature within the replay window", async () => {
    const now = 1_750_000_000_000;
    const signature = await signWebhookPayload(payload, secret, now);

    const result = await verifyWebhookSignature({
      payload,
      signatureHeader: signature,
      timestampHeader: String(now),
      secret,
      nowMs: now + 30_000,
    });

    expect(result).toEqual({ valid: true });
  });

  it("rejects tampered payloads", async () => {
    const now = 1_750_000_000_000;
    const signature = await signWebhookPayload(payload, secret, now);

    const result = await verifyWebhookSignature({
      payload: payload.replace("Cordless Drill", "Chainsaw"),
      signatureHeader: signature,
      timestampHeader: String(now),
      secret,
      nowMs: now + 1000,
    });

    expect(result.valid).toBe(false);
    expect(result.reason).toBe("Invalid HMAC signature.");
  });

  it("rejects timestamps outside the 5-minute replay window", async () => {
    const now = 1_750_000_000_000;
    const signature = await signWebhookPayload(payload, secret, now);

    const result = await verifyWebhookSignature({
      payload,
      signatureHeader: signature,
      timestampHeader: String(now),
      secret,
      nowMs: now + 6 * 60 * 1000,
    });

    expect(result.valid).toBe(false);
    expect(result.reason).toContain("replay window");
  });

  it("rejects missing headers or wrong secrets", async () => {
    const now = 1_750_000_000_000;
    const signature = await signWebhookPayload(payload, secret, now);

    const missing = await verifyWebhookSignature({
      payload,
      signatureHeader: null,
      timestampHeader: String(now),
      secret,
      nowMs: now,
    });
    expect(missing.valid).toBe(false);

    const wrongSecret = await verifyWebhookSignature({
      payload,
      signatureHeader: signature,
      timestampHeader: String(now),
      secret: "different_secret",
      nowMs: now,
    });
    expect(wrongSecret.valid).toBe(false);
  });
});
