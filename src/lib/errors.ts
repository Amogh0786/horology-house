import { randomUUID } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { logger } from "@/lib/logger";

export interface ApiErrorIssue {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId: string;
    issues?: ApiErrorIssue[];
  };
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    options: { statusCode: number; code: string; isOperational?: boolean; cause?: unknown },
  ) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.isOperational = options.isOperational ?? true;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Bad request", cause?: unknown) {
    super(message, { statusCode: 400, code: "BAD_REQUEST", cause });
  }
}

export class ValidationError extends AppError {
  public readonly issues: ApiErrorIssue[];

  constructor(message = "Validation failed", issues: ApiErrorIssue[] = [], cause?: unknown) {
    super(message, { statusCode: 400, code: "VALIDATION_ERROR", cause });
    this.issues = issues;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required", cause?: unknown) {
    super(message, { statusCode: 401, code: "UNAUTHORIZED", cause });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Forbidden", code = "FORBIDDEN", cause?: unknown) {
    super(message, { statusCode: 403, code, cause });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found", cause?: unknown) {
    super(message, { statusCode: 404, code: "NOT_FOUND", cause });
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource conflict", cause?: unknown) {
    super(message, { statusCode: 409, code: "CONFLICT", cause });
  }
}

export class RateLimitError extends AppError {
  public readonly retryAfterSeconds: number;
  public readonly limit?: number;
  public readonly remaining?: number;
  public readonly resetAt?: number;

  constructor(
    message = "Too many requests",
    options?: {
      retryAfterSeconds?: number;
      limit?: number;
      remaining?: number;
      resetAt?: number;
      cause?: unknown;
    },
  ) {
    super(message, { statusCode: 429, code: "RATE_LIMITED", cause: options?.cause });
    this.retryAfterSeconds = Math.max(1, Math.ceil(options?.retryAfterSeconds ?? 60));
    this.limit = options?.limit;
    this.remaining = options?.remaining;
    this.resetAt = options?.resetAt;
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = "Service temporarily unavailable", cause?: unknown) {
    super(message, { statusCode: 503, code: "SERVICE_UNAVAILABLE", cause });
  }
}

function buildErrorResponse(
  statusCode: number,
  code: string,
  message: string,
  requestId: string,
  issues?: ApiErrorIssue[],
  extraHeaders?: Record<string, string>,
): NextResponse<ApiErrorBody> {
  const payload: ApiErrorBody = {
    error: {
      code,
      message,
      requestId,
      ...(issues && issues.length > 0 ? { issues } : {}),
    },
  };

  return NextResponse.json(payload, {
    status: statusCode,
    headers: {
      "Cache-Control": "no-store",
      "X-Request-Id": requestId,
      ...extraHeaders,
    },
  });
}

function mapPrismaError(error: Prisma.PrismaClientKnownRequestError): {
  statusCode: number;
  code: string;
  message: string;
} | null {
  switch (error.code) {
    case "P2002":
      return {
        statusCode: 409,
        code: "CONFLICT",
        message: "A record with the supplied value already exists.",
      };
    case "P2025":
      return {
        statusCode: 404,
        code: "NOT_FOUND",
        message: "The requested record was not found.",
      };
    case "P2003":
      return {
        statusCode: 400,
        code: "BAD_REQUEST",
        message: "The request references an invalid related record.",
      };
    default:
      return null;
  }
}

export function handleApiError(
  error: unknown,
  options?: { requestId?: string; context?: string },
): NextResponse<ApiErrorBody> {
  const requestId = options?.requestId ?? randomUUID();
  const context = options?.context ?? "api";

  if (error instanceof ZodError) {
    const issues: ApiErrorIssue[] = error.issues.map((issue) => ({
      field: issue.path.join(".") || "input",
      message: issue.message,
    }));

    logger.warn({ requestId, context, issueCount: issues.length }, "Request validation failed");
    return buildErrorResponse(400, "VALIDATION_ERROR", "Invalid request input.", requestId, issues);
  }

  if (error instanceof ValidationError) {
    logger.warn({ requestId, context, code: error.code }, error.message);
    return buildErrorResponse(error.statusCode, error.code, error.message, requestId, error.issues);
  }

  if (error instanceof RateLimitError) {
    logger.warn(
      { requestId, context, code: error.code, retryAfterSeconds: error.retryAfterSeconds },
      error.message,
    );
    const rateHeaders: Record<string, string> = {
      "Retry-After": String(error.retryAfterSeconds),
    };
    if (error.limit !== undefined) {
      rateHeaders["X-RateLimit-Limit"] = String(error.limit);
    }
    if (error.remaining !== undefined) {
      rateHeaders["X-RateLimit-Remaining"] = String(error.remaining);
    }
    if (error.resetAt !== undefined) {
      rateHeaders["X-RateLimit-Reset"] = String(Math.ceil(error.resetAt / 1000));
    }
    return buildErrorResponse(
      error.statusCode,
      error.code,
      error.message,
      requestId,
      undefined,
      rateHeaders,
    );
  }

  if (error instanceof AppError) {
    if (error.statusCode >= 500) {
      logger.error({ requestId, context, code: error.code, err: error }, error.message);
    } else {
      logger.warn({ requestId, context, code: error.code }, error.message);
    }
    return buildErrorResponse(error.statusCode, error.code, error.message, requestId);
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const mapped = mapPrismaError(error);
    if (mapped) {
      logger.warn({ requestId, context, prismaCode: error.code }, mapped.message);
      return buildErrorResponse(mapped.statusCode, mapped.code, mapped.message, requestId);
    }
  }

  // Unknown errors: log full details server-side, never leak stacks, SQL, or internal IDs to clients.
  logger.error({ requestId, context, err: error }, "Unhandled API error");
  Sentry.captureException(error, {
    tags: { context, requestId },
  });
  return buildErrorResponse(500, "INTERNAL_SERVER_ERROR", "Internal server error.", requestId);
}
