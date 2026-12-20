import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { env } from "@/lib/env";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const MFA_SETUP_TTL_SECONDS = 300; // 5 minutes
const MFA_PROOF_TTL_SECONDS = 60; // 1 minute

export function getAuthSigningKey(): string {
  if (env.AUTH_SECRET && env.AUTH_SECRET.length >= 32) {
    return env.AUTH_SECRET;
  }
  if (env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET (min 32 chars) must be configured in production.");
  }
  return createHmac("sha256", "horology-dev-auth-fallback").update(env.DATABASE_URL).digest("hex");
}

function getMfaEncryptionKey(): Buffer {
  if (env.MFA_ENCRYPTION_KEY && /^[a-fA-F0-9]{64}$/.test(env.MFA_ENCRYPTION_KEY)) {
    return Buffer.from(env.MFA_ENCRYPTION_KEY, "hex");
  }
  // HKDF-like domain separation from AUTH_SECRET when dedicated MFA_ENCRYPTION_KEY is omitted.
  return createHmac("sha256", getAuthSigningKey()).update("horology-mfa-aes-256-gcm-v1").digest();
}

export function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function decodeBase32(encoded: string): Buffer {
  const cleaned = encoded.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) {
      continue;
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }

  return Buffer.from(output);
}

export function generateTotpSecret(): string {
  return encodeBase32(randomBytes(20)); // 160-bit RFC 6238 secret
}

export function buildTotpUri(params: {
  secretBase32: string;
  email: string;
  issuer?: string;
}): string {
  const issuer = params.issuer ?? "Horology House";
  const label = encodeURIComponent(`${issuer}:${params.email}`);
  const encodedIssuer = encodeURIComponent(issuer);
  return `otpauth://totp/${label}?secret=${params.secretBase32}&issuer=${encodedIssuer}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD_SECONDS}`;
}

export function computeTotpCode(
  secretBase32: string,
  timestampMs = Date.now(),
  stepOffset = 0,
): string {
  const key = decodeBase32(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / TOTP_PERIOD_SECONDS) + stepOffset;
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);

  const digest = createHmac("sha1", key).update(counterBuf).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binary =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff);

  const otp = binary % 10 ** TOTP_DIGITS;
  return otp.toString().padStart(TOTP_DIGITS, "0");
}

export function verifyTotpCode(
  secretBase32: string,
  candidateCode: string,
  timestampMs = Date.now(),
): boolean {
  if (!/^\d{6}$/.test(candidateCode)) {
    return false;
  }

  const candidateBuf = Buffer.from(candidateCode, "utf8");
  let matched = false;
  for (const offset of [-1, 0, 1]) {
    const expected = computeTotpCode(secretBase32, timestampMs, offset);
    const expectedBuf = Buffer.from(expected, "utf8");
    if (expectedBuf.length === candidateBuf.length && timingSafeEqual(expectedBuf, candidateBuf)) {
      matched = true;
    }
  }
  return matched;
}

export function encryptMfaSecret(secretBase32: string): string {
  const key = getMfaEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(secretBase32, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${authTag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

export function decryptMfaSecret(encrypted: string): string {
  const parts = encrypted.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported encrypted MFA secret format.");
  }
  const [, ivB64, tagB64, cipherB64] = parts;
  if (!ivB64 || !tagB64 || !cipherB64) {
    throw new Error("Malformed encrypted MFA secret.");
  }

  const key = getMfaEncryptionKey();
  const iv = Buffer.from(ivB64, "base64url");
  const authTag = Buffer.from(tagB64, "base64url");
  if (authTag.length !== 16) {
    throw new Error("Invalid encrypted MFA authentication tag length.");
  }
  const ciphertext = Buffer.from(cipherB64, "base64url");

  const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}

function signDomainToken(domain: string, payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getAuthSigningKey())
    .update(`${domain}:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyDomainToken(domain: string, token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }

  const expectedSig = createHmac("sha256", getAuthSigningKey())
    .update(`${domain}:${encoded}`)
    .digest("base64url");
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Record<
      string,
      unknown
    >;
    if (typeof parsed.exp !== "number" || parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function createMfaSetupToken(userId: string, secretBase32: string): string {
  return signDomainToken("mfa-setup", {
    userId,
    secretBase32,
    exp: Math.floor(Date.now() / 1000) + MFA_SETUP_TTL_SECONDS,
  });
}

export function verifyMfaSetupToken(
  token: string,
  expectedUserId: string,
): { secretBase32: string } | null {
  const parsed = verifyDomainToken("mfa-setup", token);
  if (!parsed) {
    return null;
  }
  if (parsed.userId !== expectedUserId || typeof parsed.secretBase32 !== "string") {
    return null;
  }
  return { secretBase32: parsed.secretBase32 };
}

export function createMfaVerificationProof(userId: string, sessionJti: string): string {
  return signDomainToken("mfa-proof", {
    userId,
    jti: sessionJti,
    exp: Math.floor(Date.now() / 1000) + MFA_PROOF_TTL_SECONDS,
  });
}

export function verifyMfaVerificationProof(
  token: string,
  expectedUserId: string,
  expectedJti: string,
): boolean {
  const parsed = verifyDomainToken("mfa-proof", token);
  if (!parsed) {
    return false;
  }
  return parsed.userId === expectedUserId && parsed.jti === expectedJti;
}

export function createCodVerificationToken(params: {
  userId: string;
  phone: string;
  otpVerificationId: string;
}): string {
  return signDomainToken("cod-otp-verified", {
    userId: params.userId,
    phone: params.phone,
    otpVerificationId: params.otpVerificationId,
    exp: Math.floor(Date.now() / 1000) + 600, // 10 minutes to place order
  });
}

export function verifyCodVerificationToken(
  token: string,
  expectedUserId: string,
  expectedPhone: string,
): { otpVerificationId: string } | null {
  const parsed = verifyDomainToken("cod-otp-verified", token);
  if (!parsed) {
    return null;
  }
  if (
    parsed.userId !== expectedUserId ||
    parsed.phone !== expectedPhone ||
    typeof parsed.otpVerificationId !== "string"
  ) {
    return null;
  }
  return { otpVerificationId: parsed.otpVerificationId };
}
