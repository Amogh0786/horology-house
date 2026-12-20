"use client";

import { Loader2, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

interface EnrollmentData {
  secretBase32: string;
  qrSvg: string;
  setupToken: string;
}

function MfaPanelInner({ mfaEnabled, adminEmail }: { mfaEnabled: boolean; adminEmail: string }) {
  const [enrollment, setEnrollment] = useState<EnrollmentData | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [loadingSetup, setLoadingSetup] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerateSetup() {
    setError(null);
    setLoadingSetup(true);
    try {
      const res = await fetch("/api/auth/mfa/setup", { method: "POST" });
      const json = (await res.json()) as EnrollmentData & { error?: { message?: string } };
      if (!res.ok || !json.setupToken) {
        setError(json.error?.message ?? "Could not generate MFA enrollment secret.");
        return;
      }
      setEnrollment({
        secretBase32: json.secretBase32,
        qrSvg: json.qrSvg,
        setupToken: json.setupToken,
      });
    } catch {
      setError("Network error while setting up MFA.");
    } finally {
      setLoadingSetup(false);
    }
  }

  async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (verifying) {
      return;
    }

    setError(null);
    setVerifying(true);
    try {
      const res = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          totpCode: totpCode.trim(),
          ...(enrollment ? { setupToken: enrollment.setupToken } : {}),
        }),
      });

      const json = (await res.json()) as {
        mfaProof?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.mfaProof) {
        setError(json.error?.message ?? "Invalid 6-digit verification code.");
        return;
      }

      // The server already refreshed the HttpOnly Auth.js JWT cookie via unstable_update().
      // Full navigation avoids serving a pre-MFA cached redirect from the client router.
      window.location.assign("/admin");
    } catch {
      setError("Network error while verifying code.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="rounded-sm border border-border bg-card p-6 sm:p-8">
      <div className="flex items-center gap-2 text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
        <ShieldCheck className="h-4 w-4 text-accent-text" aria-hidden="true" />
        Administrator Security
      </div>
      <h1 className="mt-2 font-serif text-3xl font-normal text-foreground">
        {mfaEnabled ? "Two-Factor Verification" : "Enroll Authenticator App"}
      </h1>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {mfaEnabled
          ? `Enter the 6-digit TOTP code from your authenticator app for ${adminEmail}.`
          : `Mandatory MFA is enabled for administrator access (${adminEmail}). Scan a QR code with Google Authenticator, 1Password, or Authy to activate your account.`}
      </p>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-sm border border-foreground/30 bg-muted px-4 py-3 text-xs text-foreground"
        >
          {error}
        </div>
      )}

      {!mfaEnabled && !enrollment && (
        <div className="mt-6">
          <Button
            type="button"
            size="lg"
            disabled={loadingSetup}
            onClick={() => void handleGenerateSetup()}
            className="w-full"
          >
            {loadingSetup ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Generating QR Code...
              </>
            ) : (
              "Generate Authenticator QR Code"
            )}
          </Button>
        </div>
      )}

      {!mfaEnabled && enrollment && (
        <div className="mt-6 space-y-4 rounded-sm border border-border bg-background p-5 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`data:image/svg+xml;utf8,${encodeURIComponent(enrollment.qrSvg)}`}
            alt="TOTP authenticator enrollment QR code"
            width={220}
            height={220}
            className="mx-auto rounded-sm border border-border bg-card p-2"
          />
          <div>
            <p className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Manual Entry Key
            </p>
            <p className="mt-1 font-mono text-xs tracking-[0.14em] break-all text-foreground select-all">
              {enrollment.secretBase32}
            </p>
          </div>
        </div>
      )}

      {(mfaEnabled || enrollment) && (
        <form onSubmit={(e) => void handleVerify(e)} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="admin-totp-code"
              className="block text-[11px] font-medium tracking-[0.12em] text-foreground uppercase"
            >
              6-Digit Authenticator Code
            </label>
            <input
              id="admin-totp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              className="mt-2 h-12 w-full rounded-sm border border-border bg-background px-4 text-center text-lg tracking-[0.35em] text-foreground tabular-nums focus:border-foreground focus:outline-none"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={verifying || totpCode.length !== 6}
            className="w-full"
          >
            {verifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Verifying...
              </>
            ) : mfaEnabled ? (
              "Verify & Enter Admin Portal"
            ) : (
              "Confirm Enrollment & Enter"
            )}
          </Button>
        </form>
      )}
    </div>
  );
}

export function AdminMfaPanel({
  mfaEnabled,
  adminEmail,
}: {
  mfaEnabled: boolean;
  adminEmail: string;
}) {
  return <MfaPanelInner mfaEnabled={mfaEnabled} adminEmail={adminEmail} />;
}
