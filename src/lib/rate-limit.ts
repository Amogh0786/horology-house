import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env } from "@/lib/env";
import { RateLimitError } from "@/lib/errors";
import { logger } from "@/lib/logger";

export type RateLimitBucket =
  | "auth_api"
  | "auth_login"
  | "auth_register"
  | "auth_mfa_verify"
  | "cod_send_otp"
  | "cod_verify_otp"
  | "checkout_payment"
  | "checkout_create"
  | "watch_search"
  | "order_track";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

interface BucketConfig {
  requests: number;
  windowSeconds: number;
  message: string;
}

export const RATE_LIMIT_BUCKETS: Record<RateLimitBucket, BucketConfig> = {
  // /api/auth/* — 5 req/min per IP
  auth_api: {
    requests: 5,
    windowSeconds: 60,
    message: "Too many authentication requests. Please wait a minute before trying again.",
  },
  // Secondary per-email credential stuffing defense inside Auth.js authorize()
  auth_login: {
    requests: 10,
    windowSeconds: 900,
    message: "Too many sign-in attempts. Please wait a few minutes before trying again.",
  },
  auth_register: {
    requests: 5,
    windowSeconds: 3600,
    message: "Too many registration attempts. Please try again later.",
  },
  auth_mfa_verify: {
    requests: 5,
    windowSeconds: 900,
    message: "Too many verification attempts. Please wait before trying again.",
  },
  // /api/checkout/cod/send-otp — 5 req/min per IP
  cod_send_otp: {
    requests: 5,
    windowSeconds: 60,
    message: "OTP request limit reached. Please wait a minute before requesting another code.",
  },
  cod_verify_otp: {
    requests: 5,
    windowSeconds: 900,
    message: "Too many OTP verification attempts. Please wait before trying again.",
  },
  // /api/checkout/* and /api/payments/* — 10 req/min per IP + user
  checkout_payment: {
    requests: 10,
    windowSeconds: 60,
    message: "Too many checkout or payment requests. Please wait a moment and retry.",
  },
  checkout_create: {
    requests: 10,
    windowSeconds: 60,
    message: "Too many checkout requests. Please wait a moment and retry.",
  },
  // /api/watches/search — 60 req/min per IP
  watch_search: {
    requests: 60,
    windowSeconds: 60,
    message: "Too many search requests. Please slow down and try again shortly.",
  },
  order_track: {
    requests: 10,
    windowSeconds: 900,
    message: "Too many tracking lookup attempts. Please wait before trying again.",
  },
};

const upstashLimiters = new Map<RateLimitBucket, Ratelimit>();
let cachedRedis: Redis | null | undefined;
let warnedMissingRedis = false;

// Process-local sliding window fallback for local dev/CI when Upstash Redis is not configured.
const memoryWindows = new Map<string, number[]>();

function getRedis(): Redis | null {
  if (cachedRedis !== undefined) {
    return cachedRedis;
  }
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    cachedRedis = new Redis({
      url: env.UPSTASH_REDIS_REST_URL,
      token: env.UPSTASH_REDIS_REST_TOKEN,
    });
    return cachedRedis;
  }
  cachedRedis = null;
  return null;
}

function getUpstashLimiter(bucket: RateLimitBucket, redis: Redis): Ratelimit {
  const existing = upstashLimiters.get(bucket);
  if (existing) {
    return existing;
  }
  const config = RATE_LIMIT_BUCKETS[bucket];
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(config.requests, `${config.windowSeconds} s`),
    prefix: `horology:rl:${bucket}`,
    analytics: false,
  });
  upstashLimiters.set(bucket, limiter);
  return limiter;
}

function checkMemoryWindow(bucket: RateLimitBucket, key: string): RateLimitResult {
  const config = RATE_LIMIT_BUCKETS[bucket];
  const now = Date.now();
  const windowMs = config.windowSeconds * 1000;
  const windowStart = now - windowMs;
  const fullKey = `${bucket}:${key}`;
  const recent = (memoryWindows.get(fullKey) ?? []).filter((ts) => ts > windowStart);

  if (recent.length >= config.requests) {
    memoryWindows.set(fullKey, recent);
    const oldest = recent[0] ?? now;
    const resetAt = oldest + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    return {
      allowed: false,
      limit: config.requests,
      remaining: 0,
      resetAt,
      retryAfterSeconds,
    };
  }

  recent.push(now);
  memoryWindows.set(fullKey, recent);
  const oldest = recent[0] ?? now;
  const resetAt = oldest + windowMs;

  return {
    allowed: true,
    limit: config.requests,
    remaining: Math.max(0, config.requests - recent.length),
    resetAt,
    retryAfterSeconds: 0,
  };
}

export async function checkRateLimit(
  bucket: RateLimitBucket,
  identifier: string,
): Promise<RateLimitResult> {
  const normalizedId = identifier.trim().toLowerCase() || "anonymous";
  const config = RATE_LIMIT_BUCKETS[bucket];
  const redis = getRedis();

  if (redis) {
    const limiter = getUpstashLimiter(bucket, redis);
    const result = await limiter.limit(normalizedId);
    const now = Date.now();
    const resetAt = result.reset > 0 ? result.reset : now + config.windowSeconds * 1000;
    const retryAfterSeconds = result.success ? 0 : Math.max(1, Math.ceil((resetAt - now) / 1000));

    return {
      allowed: result.success,
      limit: result.limit,
      remaining: Math.max(0, result.remaining),
      resetAt,
      retryAfterSeconds,
    };
  }

  if (env.NODE_ENV === "production" && !warnedMissingRedis) {
    warnedMissingRedis = true;
    logger.warn(
      { bucket },
      "Upstash Redis is not configured; falling back to process-local rate limiter.",
    );
  }

  return checkMemoryWindow(bucket, normalizedId);
}

export async function assertRateLimit(
  bucket: RateLimitBucket,
  identifier: string,
): Promise<RateLimitResult> {
  const result = await checkRateLimit(bucket, identifier);
  if (!result.allowed) {
    throw new RateLimitError(RATE_LIMIT_BUCKETS[bucket].message, {
      retryAfterSeconds: result.retryAfterSeconds,
      limit: result.limit,
      remaining: result.remaining,
      resetAt: result.resetAt,
    });
  }
  return result;
}

export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
}

export function extractClientIp(headers: Headers): string {
  // Only trust CF-Connecting-IP when origin accepts traffic strictly from Cloudflare (see docs/TRAFFIC_AND_CDN.md).
  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp) {
    return cfIp;
  }
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }
  return headers.get("x-real-ip")?.trim() || "local";
}

export function resetMemoryRateLimitsForTest(): void {
  memoryWindows.clear();
  warnedMissingRedis = false;
}
