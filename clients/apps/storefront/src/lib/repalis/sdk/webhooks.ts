import { createHmac, timingSafeEqual } from "node:crypto";

export type WebhookEventName = string;

export interface WebhookEvent<Name extends string = string> {
  id: string;
  name: Name;
  created_at: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  metadata: Record<string, unknown>;
}

export function verifyWebhookSignature(
  payload: string,
  signature: string,
  timestamp: string,
  secret: string,
  toleranceSeconds = 300,
): boolean {
  if (!payload || !signature || !timestamp || !secret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (toleranceSeconds > 0 && Math.abs(Date.now() / 1000 - ts) > toleranceSeconds) {
    return false;
  }
  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const sigBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== sigBuf.length) return false;
  return timingSafeEqual(expectedBuf, sigBuf);
}
