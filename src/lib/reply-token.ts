import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { env } from "@/lib/env";

export function generateReplyToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashReplyToken(token: string): string {
  const hmac = createHmac("sha256", env.INVITE_PEPPER);
  hmac.update(token);
  return hmac.digest("hex");
}

export function verifyReplyToken(token: string, storedHash: string): boolean {
  const computedHash = hashReplyToken(token);
  const computedBuffer = Buffer.from(computedHash, "hex");
  const storedBuffer = Buffer.from(storedHash, "hex");

  if (computedBuffer.length !== storedBuffer.length) {
    return false;
  }

  return timingSafeEqual(computedBuffer, storedBuffer);
}
