import * as Sentry from "@sentry/nextjs";
import { parseTracesSampleRate, scrubSentryEvent } from "@/lib/sentry-scrub";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NODE_ENV ?? "development",
  tracesSampleRate: parseTracesSampleRate(
    process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    process.env.NODE_ENV,
  ),
  replaysOnErrorSampleRate: 0,
  beforeSend: scrubSentryEvent,
});
