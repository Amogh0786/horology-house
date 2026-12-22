import "server-only";
import { z } from "zod";

const emptyToUndefined = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((value) => {
    if (typeof value === "string" && value.trim() === "") {
      return undefined;
    }
    return value;
  }, schema.optional());

const postgresUrlSchema = z
  .string()
  .trim()
  .min(1, "DATABASE_URL is required")
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "postgresql:" || parsed.protocol === "postgres:";
    } catch {
      return false;
    }
  }, "Must be a valid PostgreSQL connection URL (postgresql:// or postgres://)");

const httpUrlSchema = z
  .string()
  .trim()
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Must be a valid HTTP/HTTPS URL");

const booleanStringSchema = z.preprocess((value) => {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "" || normalized === "true" || normalized === "1") {
      return true;
    }
    if (normalized === "false" || normalized === "0") {
      return false;
    }
  }
  return value;
}, z.boolean());

const positiveIntSchema = z.preprocess((value) => {
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : value;
  }
  return undefined;
}, z.number().int().positive());

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DATABASE_URL: postgresUrlSchema,
  DATABASE_URL_POOLED: emptyToUndefined(postgresUrlSchema),
  DIRECT_URL: emptyToUndefined(postgresUrlSchema),
  NEXT_PUBLIC_APP_URL: httpUrlSchema.default("http://localhost:3000"),

  // Auth & Admin MFA
  AUTH_SECRET: emptyToUndefined(z.string().min(32, "AUTH_SECRET must be at least 32 characters")),
  MFA_ENCRYPTION_KEY: emptyToUndefined(
    z
      .string()
      .regex(
        /^[a-fA-F0-9]{64}$/,
        "MFA_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)",
      ),
  ),
  ADMIN_REQUIRE_MFA: booleanStringSchema.default(true),

  // Checkout, Kill Switches & COD Policy
  ENABLE_CHECKOUT: booleanStringSchema.default(true),
  ENABLE_COD: booleanStringSchema.default(true),
  COD_MAX_PAISE: positiveIntSchema.default(2500000), // ₹25,000 default

  // Security & CORS
  CORS_ALLOWED_ORIGINS: emptyToUndefined(z.string().min(1)),
  TRUST_CLOUDFLARE_HEADERS: booleanStringSchema.default(false),

  // Razorpay Payments (never prefix secrets with NEXT_PUBLIC_)
  RAZORPAY_KEY_ID: emptyToUndefined(z.string().min(1)),
  RAZORPAY_KEY_SECRET: emptyToUndefined(z.string().min(1)),
  RAZORPAY_WEBHOOK_SECRET: emptyToUndefined(z.string().min(1)),

  // SMS OTP Provider
  SMS_PROVIDER: z.enum(["console_dev", "msg91", "twilio"]).default("console_dev"),
  MSG91_AUTH_KEY: emptyToUndefined(z.string().min(1)),
  MSG91_TEMPLATE_ID: emptyToUndefined(z.string().min(1)),
  TWILIO_ACCOUNT_SID: emptyToUndefined(z.string().min(1)),
  TWILIO_AUTH_TOKEN: emptyToUndefined(z.string().min(1)),
  TWILIO_FROM_NUMBER: emptyToUndefined(z.string().min(1)),

  // Image Storage Adapter
  IMAGE_STORAGE_PROVIDER: z.enum(["local", "cloudinary", "uploadthing"]).default("local"),
  ALLOW_LOCAL_UPLOADS_IN_PROD: booleanStringSchema.default(false),
  CLOUDINARY_CLOUD_NAME: emptyToUndefined(z.string().min(1)),
  CLOUDINARY_API_KEY: emptyToUndefined(z.string().min(1)),
  CLOUDINARY_API_SECRET: emptyToUndefined(z.string().min(1)),
  UPLOADTHING_TOKEN: emptyToUndefined(z.string().min(1)),

  // Rate Limiting & Observability
  UPSTASH_REDIS_REST_URL: emptyToUndefined(httpUrlSchema),
  UPSTASH_REDIS_REST_TOKEN: emptyToUndefined(z.string().min(1)),
  SENTRY_DSN: emptyToUndefined(httpUrlSchema),
  NEXT_PUBLIC_SENTRY_DSN: emptyToUndefined(httpUrlSchema),

  // Seed Accounts
  SEED_ADMIN_EMAIL: emptyToUndefined(z.email()),
  SEED_ADMIN_PASSWORD: emptyToUndefined(z.string().min(12)),
  SEED_CUSTOMER_EMAIL: emptyToUndefined(z.email()),
  SEED_CUSTOMER_PASSWORD: emptyToUndefined(z.string().min(12)),
});

export type AppEnv = z.infer<typeof serverEnvSchema>;

export function parseEnv(source: Record<string, string | undefined>): AppEnv {
  const result = serverEnvSchema.safeParse({
    NODE_ENV: source.NODE_ENV,
    LOG_LEVEL: source.LOG_LEVEL,
    DATABASE_URL: source.DATABASE_URL,
    DATABASE_URL_POOLED: source.DATABASE_URL_POOLED,
    DIRECT_URL: source.DIRECT_URL,
    NEXT_PUBLIC_APP_URL: source.NEXT_PUBLIC_APP_URL,
    AUTH_SECRET: source.AUTH_SECRET,
    MFA_ENCRYPTION_KEY: source.MFA_ENCRYPTION_KEY,
    ADMIN_REQUIRE_MFA: source.ADMIN_REQUIRE_MFA ?? "true",
    ENABLE_CHECKOUT: source.ENABLE_CHECKOUT ?? "true",
    ENABLE_COD: source.ENABLE_COD ?? "true",
    COD_MAX_PAISE: source.COD_MAX_PAISE,
    CORS_ALLOWED_ORIGINS: source.CORS_ALLOWED_ORIGINS,
    TRUST_CLOUDFLARE_HEADERS: source.TRUST_CLOUDFLARE_HEADERS ?? "false",
    RAZORPAY_KEY_ID: source.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: source.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: source.RAZORPAY_WEBHOOK_SECRET,
    SMS_PROVIDER: source.SMS_PROVIDER || undefined,
    MSG91_AUTH_KEY: source.MSG91_AUTH_KEY,
    MSG91_TEMPLATE_ID: source.MSG91_TEMPLATE_ID,
    TWILIO_ACCOUNT_SID: source.TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN: source.TWILIO_AUTH_TOKEN,
    TWILIO_FROM_NUMBER: source.TWILIO_FROM_NUMBER,
    IMAGE_STORAGE_PROVIDER: source.IMAGE_STORAGE_PROVIDER || undefined,
    ALLOW_LOCAL_UPLOADS_IN_PROD: source.ALLOW_LOCAL_UPLOADS_IN_PROD ?? "false",
    CLOUDINARY_CLOUD_NAME: source.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: source.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: source.CLOUDINARY_API_SECRET,
    UPLOADTHING_TOKEN: source.UPLOADTHING_TOKEN,
    UPSTASH_REDIS_REST_URL: source.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: source.UPSTASH_REDIS_REST_TOKEN,
    SENTRY_DSN: source.SENTRY_DSN,
    NEXT_PUBLIC_SENTRY_DSN: source.NEXT_PUBLIC_SENTRY_DSN,
    SEED_ADMIN_EMAIL: source.SEED_ADMIN_EMAIL,
    SEED_ADMIN_PASSWORD: source.SEED_ADMIN_PASSWORD,
    SEED_CUSTOMER_EMAIL: source.SEED_CUSTOMER_EMAIL,
    SEED_CUSTOMER_PASSWORD: source.SEED_CUSTOMER_PASSWORD,
  });

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  return result.data;
}

export const env: AppEnv = parseEnv(process.env);
