import pino, { type DestinationStream, type Logger } from "pino";

const VALID_LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
type LogLevel = (typeof VALID_LOG_LEVELS)[number];

const SENSITIVE_FIELDS = [
  "password",
  "passwordHash",
  "token",
  "setupToken",
  "codVerificationToken",
  "authorization",
  "cookie",
  "phone",
  "email",
  "address",
  "otp",
  "otpHash",
  "totpCode",
  "mfaSecret",
  "mfaSecretEncrypted",
  "secret",
  "apiSecret",
  "razorpaySignature",
  "razorpayKeySecret",
  "razorpayWebhookSecret",
  "shippingAddressSnapshot",
] as const;

// Covers top-level, 1-level nested, 2-level nested, and common HTTP header paths.
export const REDACT_PATHS: string[] = [
  ...SENSITIVE_FIELDS,
  ...SENSITIVE_FIELDS.map((field) => `*.${field}`),
  ...SENSITIVE_FIELDS.map((field) => `*.*.${field}`),
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers.x-razorpay-signature",
  "headers.authorization",
  "headers.cookie",
  "headers.x-razorpay-signature",
];

function resolveLogLevel(raw: string | undefined): LogLevel {
  if (raw && (VALID_LOG_LEVELS as readonly string[]).includes(raw)) {
    return raw as LogLevel;
  }
  return process.env.NODE_ENV === "test" ? "silent" : "info";
}

export function createLogger(options?: {
  level?: LogLevel;
  destination?: DestinationStream;
}): Logger {
  const pinoOptions: pino.LoggerOptions = {
    level: options?.level ?? resolveLogLevel(process.env.LOG_LEVEL),
    base: {
      service: "horology-ecommerce",
      env: process.env.NODE_ENV ?? "development",
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level(label) {
        return { level: label };
      },
    },
    redact: {
      paths: REDACT_PATHS,
      censor: "[REDACTED]",
    },
  };

  return options?.destination ? pino(pinoOptions, options.destination) : pino(pinoOptions);
}

export const logger: Logger = createLogger();
