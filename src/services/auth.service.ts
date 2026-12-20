import "server-only";
import QRCode from "qrcode";
import { AuthError } from "next-auth";
import { signIn, signOut, unstable_update } from "@/auth";
import { requireAuth } from "@/lib/auth-guards";
import { ConflictError, ForbiddenError, UnauthorizedError } from "@/lib/errors";
import { hashPassword } from "@/lib/password";
import { normalizeIndianPhone } from "@/lib/phone";
import { getSession } from "@/lib/session";
import {
  buildTotpUri,
  createMfaSetupToken,
  createMfaVerificationProof,
  decryptMfaSecret,
  encryptMfaSecret,
  generateTotpSecret,
  verifyMfaSetupToken,
  verifyTotpCode,
} from "@/lib/totp";
import {
  createCustomerUser,
  enableUserMfa,
  findUserAuthStateById,
  findUserByEmail,
} from "@/repositories/user.repository";
import { mergeGuestCartIntoUserCart } from "@/services/cart.service";

export interface AuthenticatedUserDto {
  id: string;
  email: string;
  name: string;
  role: "CUSTOMER" | "ADMIN";
  mfaEnabled: boolean;
  mfaVerified: boolean;
}

export async function loginWithPassword(
  email: string,
  password: string,
): Promise<AuthenticatedUserDto> {
  try {
    await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      throw new UnauthorizedError("Invalid email or password.");
    }
    throw error;
  }

  const user = await findUserByEmail(email);
  if (!user || !user.isActive) {
    throw new UnauthorizedError("Invalid email or password.");
  }

  await mergeGuestCartIntoUserCart(user.id);

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    mfaEnabled: user.mfaEnabled,
    mfaVerified: false,
  };
}

export async function registerCustomerAccount(input: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}): Promise<AuthenticatedUserDto> {
  const existing = await findUserByEmail(input.email);
  if (existing) {
    throw new ConflictError("An account with this email already exists.");
  }

  const normalizedPhone = input.phone ? normalizeIndianPhone(input.phone) : undefined;
  const passwordHash = await hashPassword(input.password);
  const created = await createCustomerUser({
    name: input.name,
    email: input.email,
    passwordHash,
    phone: normalizedPhone,
  });

  await signIn("credentials", {
    email: input.email,
    password: input.password,
    redirect: false,
  });

  await mergeGuestCartIntoUserCart(created.id);

  return {
    id: created.id,
    email: created.email,
    name: created.name,
    role: created.role,
    mfaEnabled: created.mfaEnabled,
    mfaVerified: false,
  };
}

export async function logoutCurrentSession(): Promise<void> {
  await signOut({ redirect: false });
}

export async function getCurrentUser(): Promise<AuthenticatedUserDto | null> {
  const session = await getSession();
  if (!session) {
    return null;
  }

  return {
    id: session.userId,
    email: session.email,
    name: session.name,
    role: session.role,
    mfaEnabled: session.mfaEnabled,
    mfaVerified: session.mfaVerified,
  };
}

export async function initiateAdminMfaEnrollment(): Promise<{
  secretBase32: string;
  otpauthUri: string;
  qrSvg: string;
  setupToken: string;
}> {
  const sessionUser = await requireAuth();
  if (sessionUser.role !== "ADMIN") {
    throw new ForbiddenError("Administrator access is required.", "ADMIN_REQUIRED");
  }

  const secretBase32 = generateTotpSecret();
  const otpauthUri = buildTotpUri({ secretBase32, email: sessionUser.email });
  const qrSvg = await QRCode.toString(otpauthUri, {
    type: "svg",
    margin: 1,
    width: 220,
    color: {
      dark: "#111111",
      light: "#FFFFFF",
    },
  });
  const setupToken = createMfaSetupToken(sessionUser.userId, secretBase32);

  return { secretBase32, otpauthUri, qrSvg, setupToken };
}

export async function verifyAdminMfaTotp(input: {
  totpCode: string;
  setupToken?: string;
}): Promise<{ mfaProof: string; enrolled: boolean }> {
  const sessionUser = await requireAuth();
  if (sessionUser.role !== "ADMIN") {
    throw new ForbiddenError("Administrator access is required.", "ADMIN_REQUIRED");
  }

  const dbUser = await findUserAuthStateById(sessionUser.userId);
  if (!dbUser || !dbUser.isActive) {
    throw new UnauthorizedError("Account is not active.");
  }

  let enrolled = false;
  let secretToVerify: string;

  if (input.setupToken) {
    if (dbUser.mfaEnabled && !sessionUser.mfaVerified) {
      throw new ForbiddenError(
        "MFA is already enrolled. Verify using your existing authenticator app.",
        "MFA_REQUIRED",
      );
    }
    const verifiedSetup = verifyMfaSetupToken(input.setupToken, sessionUser.userId);
    if (!verifiedSetup) {
      throw new UnauthorizedError("MFA setup session expired. Please generate a new QR code.");
    }
    secretToVerify = verifiedSetup.secretBase32;
    const valid = verifyTotpCode(secretToVerify, input.totpCode);
    if (!valid) {
      throw new UnauthorizedError("Invalid 6-digit verification code.");
    }
    const encrypted = encryptMfaSecret(secretToVerify);
    await enableUserMfa(dbUser.id, encrypted);
    enrolled = true;
  } else {
    if (!dbUser.mfaEnabled || !dbUser.mfaSecretEncrypted) {
      throw new ForbiddenError("MFA enrollment is required first.", "MFA_ENROLLMENT_REQUIRED");
    }
    secretToVerify = decryptMfaSecret(dbUser.mfaSecretEncrypted);
    const valid = verifyTotpCode(secretToVerify, input.totpCode);
    if (!valid) {
      throw new UnauthorizedError("Invalid 6-digit verification code.");
    }
  }

  const mfaProof = createMfaVerificationProof(dbUser.id, sessionUser.sessionJti);
  // Update the HttpOnly Auth.js JWT cookie server-side right inside this route handler
  // so subsequent navigation to /admin sees mfaVerified=true immediately (no client race).
  const updated = await unstable_update({ mfaProof });
  if (!updated?.user?.mfaVerified) {
    throw new UnauthorizedError("Could not refresh MFA session state. Please sign in again.");
  }
  return { mfaProof, enrolled };
}
