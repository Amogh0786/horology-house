import "server-only";
import { env } from "@/lib/env";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import { getSession, type SessionPayload } from "@/lib/session";
import { findUserAuthStateById } from "@/repositories/user.repository";

export interface VerifiedSessionUser extends SessionPayload {
  dbMfaEnabled: boolean;
}

export async function requireAuth(): Promise<VerifiedSessionUser> {
  const session = await getSession();
  if (!session) {
    throw new UnauthorizedError("Please sign in to continue.");
  }

  const user = await findUserAuthStateById(session.userId);
  if (!user || !user.isActive) {
    throw new UnauthorizedError("Your session is no longer active. Please sign in again.");
  }

  return {
    ...session,
    role: user.role,
    dbMfaEnabled: user.mfaEnabled,
  };
}

export async function requireAdmin(options?: {
  requireMfa?: boolean;
}): Promise<VerifiedSessionUser> {
  const user = await requireAuth();
  if (user.role !== "ADMIN") {
    throw new ForbiddenError("Administrator access is required.", "ADMIN_REQUIRED");
  }

  const enforceMfa = options?.requireMfa ?? env.ADMIN_REQUIRE_MFA;
  if (enforceMfa) {
    if (!user.dbMfaEnabled) {
      throw new ForbiddenError(
        "Multi-factor authentication enrollment is required for administrator access.",
        "MFA_ENROLLMENT_REQUIRED",
      );
    }
    if (!user.mfaVerified) {
      throw new ForbiddenError(
        "Please complete MFA verification to access administrator resources.",
        "MFA_REQUIRED",
      );
    }
  }

  return user;
}
