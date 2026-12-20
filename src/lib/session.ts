import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { auth } from "@/auth";
import { env } from "@/lib/env";
import { getAuthSigningKey } from "@/lib/totp";

export const GUEST_CART_COOKIE_NAME = "hh_cart";
const GUEST_CART_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface SessionPayload {
  userId: string;
  role: "CUSTOMER" | "ADMIN";
  name: string;
  email: string;
  mfaEnabled: boolean;
  mfaVerified: boolean;
  sessionJti: string;
}

const guestCartPayloadSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            watchId: z.uuid(),
            quantity: z.number().int().min(1).max(5),
          })
          .strict(),
      )
      .max(20),
    exp: z.number().int().positive(),
  })
  .strict();

export interface GuestCartItem {
  watchId: string;
  quantity: number;
}

function signData(encodedPayload: string): string {
  return createHmac("sha256", getAuthSigningKey()).update(encodedPayload).digest("base64url");
}

function encodeSignedToken(payload: unknown): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signData(encoded);
  return `${encoded}.${signature}`;
}

function verifySignedToken<T>(token: string | undefined, schema: z.ZodType<T>): T | null {
  if (!token) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }

  const expectedSig = signData(encoded);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsedJson: unknown = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    const result = schema.safeParse(parsedJson);
    if (!result.success) {
      return null;
    }

    const exp = (result.data as { exp?: number }).exp;
    if (typeof exp !== "number" || exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return result.data;
  } catch {
    return null;
  }
}

function cookieBaseOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export async function getSession(): Promise<SessionPayload | null> {
  const session = await auth();
  const user = session?.user;
  if (!user || !user.id || !user.role) {
    return null;
  }

  return {
    userId: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    mfaEnabled: Boolean(user.mfaEnabled),
    mfaVerified: Boolean(user.mfaVerified),
    sessionJti: user.sessionJti,
  };
}

export async function readGuestCartItems(): Promise<GuestCartItem[]> {
  const store = await cookies();
  const parsed = verifySignedToken(
    store.get(GUEST_CART_COOKIE_NAME)?.value,
    guestCartPayloadSchema,
  );
  return parsed?.items ?? [];
}

export async function writeGuestCartItems(items: GuestCartItem[]): Promise<void> {
  const store = await cookies();
  const exp = Math.floor(Date.now() / 1000) + GUEST_CART_TTL_SECONDS;
  const bounded = items.slice(0, 20);
  store.set(
    GUEST_CART_COOKIE_NAME,
    encodeSignedToken({ items: bounded, exp }),
    cookieBaseOptions(GUEST_CART_TTL_SECONDS),
  );
}

export async function clearGuestCartCookie(): Promise<void> {
  const store = await cookies();
  store.set(GUEST_CART_COOKIE_NAME, "", cookieBaseOptions(0));
}
