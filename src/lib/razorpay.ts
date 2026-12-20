import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import { env } from "@/lib/env";
import { ServiceUnavailableError } from "@/lib/errors";

let cachedClient: Razorpay | null = null;

export function getRazorpayPublicKeyId(): string {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new ServiceUnavailableError(
      "Online payment gateway is not configured yet. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.",
    );
  }
  return env.RAZORPAY_KEY_ID;
}

export function getRazorpayClient(): Razorpay {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new ServiceUnavailableError(
      "Online payment gateway is not configured yet. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.",
    );
  }

  if (!cachedClient) {
    cachedClient = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
  }
  return cachedClient;
}

export function verifyHmacSha256Hex(
  payload: string,
  providedSignature: string,
  secret: string,
): boolean {
  if (!providedSignature || !secret) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(payload, "utf8").digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(providedSignature.trim().toLowerCase(), "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  secretOverride?: string;
}): boolean {
  const secret = params.secretOverride ?? env.RAZORPAY_KEY_SECRET;
  if (!secret) {
    throw new ServiceUnavailableError(
      "Razorpay secret is not configured. Cannot verify payment signature.",
    );
  }
  const signedPayload = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  return verifyHmacSha256Hex(signedPayload, params.razorpaySignature, secret);
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  secretOverride?: string;
}): boolean {
  const secret = params.secretOverride ?? env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    throw new ServiceUnavailableError(
      "Razorpay webhook secret is not configured. Cannot verify webhook signature.",
    );
  }
  if (!params.signatureHeader) {
    return false;
  }
  return verifyHmacSha256Hex(params.rawBody, params.signatureHeader, secret);
}
