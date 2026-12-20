import "server-only";
import { randomUUID } from "node:crypto";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { env } from "@/lib/env";
import { verifyPassword } from "@/lib/password";
import { assertRateLimit } from "@/lib/rate-limit";
import { getAuthSigningKey, verifyMfaVerificationProof } from "@/lib/totp";
import { findUserByEmail } from "@/repositories/user.repository";
import { loginSchema } from "@/validators/auth.validator";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  secret: getAuthSigningKey(),
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
  pages: {
    signIn: "/account/sign-in",
  },
  cookies: {
    sessionToken: {
      name:
        env.NODE_ENV === "production" ? "__Secure-authjs.session-token" : "authjs.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: env.NODE_ENV === "production",
        maxAge: SESSION_MAX_AGE_SECONDS,
      },
    },
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = loginSchema.safeParse({
          email: rawCredentials?.email,
          password: rawCredentials?.password,
        });
        if (!parsed.success) {
          return null;
        }

        const { email, password } = parsed.data;
        try {
          await assertRateLimit("auth_login", `email:${email}`);
        } catch {
          return null;
        }

        const user = await findUserByEmail(email);
        if (!user || !user.isActive) {
          return null;
        }

        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          mfaEnabled: user.mfaEnabled,
          mfaVerified: false,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user, trigger, session }) {
      if (user) {
        token.userId = user.id;
        token.role = user.role;
        token.name = user.name ?? user.email ?? "Client";
        token.email = user.email ?? "";
        token.mfaEnabled = Boolean(user.mfaEnabled);
        token.mfaVerified = false;
        token.sessionJti = randomUUID();
        return token;
      }

      if (trigger === "update" && session && typeof session === "object") {
        const updatePayload = session as { mfaProof?: unknown };
        if (
          typeof updatePayload.mfaProof === "string" &&
          typeof token.userId === "string" &&
          typeof token.sessionJti === "string" &&
          verifyMfaVerificationProof(updatePayload.mfaProof, token.userId, token.sessionJti)
        ) {
          token.mfaEnabled = true;
          token.mfaVerified = true;
        }
      }

      return token;
    },
    session({ session, token }) {
      if (token.userId) {
        session.user = {
          ...session.user,
          id: token.userId,
          email: token.email,
          name: token.name,
          role: token.role,
          mfaEnabled: Boolean(token.mfaEnabled),
          mfaVerified: Boolean(token.mfaVerified),
          sessionJti: token.sessionJti,
        };
      }
      return session;
    },
  },
});
