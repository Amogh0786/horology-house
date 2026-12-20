import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface User {
    id: string;
    role: "CUSTOMER" | "ADMIN";
    mfaEnabled: boolean;
    mfaVerified: boolean;
  }

  interface Session {
    mfaProof?: string;
    user: {
      id: string;
      email: string;
      name: string;
      role: "CUSTOMER" | "ADMIN";
      mfaEnabled: boolean;
      mfaVerified: boolean;
      sessionJti: string;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId: string;
    role: "CUSTOMER" | "ADMIN";
    name: string;
    email: string;
    mfaEnabled: boolean;
    mfaVerified: boolean;
    sessionJti: string;
  }
}
