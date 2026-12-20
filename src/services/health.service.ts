import { ServiceUnavailableError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { pingDatabase } from "@/repositories/health.repository";

export interface HealthStatus {
  status: "ok";
  database: "up";
  latencyMs: number;
  timestamp: string;
}

export async function checkSystemHealth(requestId?: string): Promise<HealthStatus> {
  const startedAt = performance.now();

  try {
    const isReachable = await pingDatabase();
    if (!isReachable) {
      throw new ServiceUnavailableError("Database health check failed.");
    }

    return {
      status: "ok",
      database: "up",
      latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof ServiceUnavailableError) {
      throw error;
    }

    logger.error(
      { requestId, context: "health", err: error },
      "Database connectivity check failed",
    );
    throw new ServiceUnavailableError("Database unavailable.");
  }
}
