import type { ErrorEvent } from "@sentry/nextjs";

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|authorization|cookie|signature|otp|totp|email|phone|address|api[_-]?key)/i;

function scrubRecord(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubRecord(item, depth + 1));
  }
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      result[key] = "[REDACTED]";
    } else {
      result[key] = scrubRecord(entry, depth + 1);
    }
  }
  return result;
}

export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.user) {
    event.user = event.user.id ? { id: String(event.user.id) } : undefined;
  }

  if (event.request) {
    if (event.request.headers) {
      event.request.headers = scrubRecord(event.request.headers) as Record<string, string>;
    }
    if (event.request.cookies) {
      event.request.cookies = { redacted: "[REDACTED]" };
    }
    if (event.request.data) {
      event.request.data = scrubRecord(event.request.data);
    }
  }

  if (event.extra) {
    event.extra = scrubRecord(event.extra) as Record<string, unknown>;
  }

  return event;
}

export function parseTracesSampleRate(
  raw: string | undefined,
  nodeEnv: string | undefined,
): number {
  if (raw) {
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 0 && num <= 1) {
      return num;
    }
  }
  return nodeEnv === "production" ? 0.1 : 0;
}
