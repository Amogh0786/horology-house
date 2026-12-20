"use client";

import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function SignInForm({ redirectTo = "/account/orders" }: { redirectTo?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const json = (await response.json()) as {
        user?: { role?: "CUSTOMER" | "ADMIN" };
        error?: { message?: string };
      };

      if (!response.ok) {
        setError(json.error?.message ?? "Sign in failed. Please check your credentials.");
        return;
      }

      let safeTarget =
        redirectTo.startsWith("/") && !redirectTo.startsWith("//") ? redirectTo : "/account/orders";

      if (json.user?.role === "ADMIN" && safeTarget === "/account/orders") {
        safeTarget = "/admin";
      }

      router.push(safeTarget);
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-sm border border-border bg-muted px-4 py-3 text-xs text-foreground"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="signin-email"
          className="block text-[11px] font-medium tracking-[0.12em] text-foreground uppercase"
        >
          Email Address
        </label>
        <input
          id="signin-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="mt-2 h-11 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="signin-password"
          className="block text-[11px] font-medium tracking-[0.12em] text-foreground uppercase"
        >
          Password
        </label>
        <input
          id="signin-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-2 h-11 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
        />
      </div>

      <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Signing In...
          </>
        ) : (
          "Sign In"
        )}
      </Button>
    </form>
  );
}
