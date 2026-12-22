const SIGNATURE_PREFIX = "sha256=";
const DEFAULT_MAX_AGE_MS = 5 * 60 * 1000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  return globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

/**
 * Signs `<timestamp>.<payload>` with HMAC-SHA256 and returns `sha256=<hex>`.
 */
export async function signWebhookPayload(
  payload: string,
  secret: string,
  timestampMs: number
): Promise<string> {
  if (!secret) {
    throw new Error("Webhook secret is required for signing.");
  }
  const key = await importHmacKey(secret);
  const message = `${timestampMs}.${payload}`;
  const signatureBuffer = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message)
  );
  return `${SIGNATURE_PREFIX}${toHex(new Uint8Array(signatureBuffer))}`;
}

export interface VerifyWebhookParams {
  payload: string;
  signatureHeader: string | null;
  timestampHeader: string | null;
  secret: string;
  nowMs?: number;
  maxAgeMs?: number;
}

export interface VerifyWebhookResult {
  valid: boolean;
  reason?: string;
}

/**
 * Verifies an incoming HMAC-SHA256 webhook signature and replay window.
 */
export async function verifyWebhookSignature({
  payload,
  signatureHeader,
  timestampHeader,
  secret,
  nowMs = Date.now(),
  maxAgeMs = DEFAULT_MAX_AGE_MS,
}: VerifyWebhookParams): Promise<VerifyWebhookResult> {
  if (!secret) {
    return { valid: false, reason: "Missing server webhook secret." };
  }
  if (!signatureHeader || !timestampHeader) {
    return { valid: false, reason: "Missing signature or timestamp headers." };
  }
  if (!signatureHeader.startsWith(SIGNATURE_PREFIX)) {
    return { valid: false, reason: "Malformed signature header." };
  }

  const parsedTimestamp = Number(timestampHeader);
  if (!Number.isFinite(parsedTimestamp)) {
    return { valid: false, reason: "Invalid timestamp header." };
  }

  if (Math.abs(nowMs - parsedTimestamp) > maxAgeMs) {
    return { valid: false, reason: "Webhook timestamp outside replay window." };
  }

  const expected = await signWebhookPayload(payload, secret, parsedTimestamp);
  if (!constantTimeEqual(signatureHeader.toLowerCase(), expected.toLowerCase())) {
    return { valid: false, reason: "Invalid HMAC signature." };
  }

  return { valid: true };
}
