"use client";

import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function RegisterForm({ redirectTo = "/account/orders" }: { redirectTo?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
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
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          ...(phone.trim() ? { phone: phone.trim() } : {}),
        }),
      });

      const json = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        setError(json.error?.message ?? "Could not create your account.");
        return;
      }

      const safeTarget =
        redirectTo.startsWith("/") && !redirectTo.startsWith("//") ? redirectTo : "/account/orders";
      router.push(safeTarget);
      router.refresh();
    } catch {
      setError("Network error while creating account. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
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
          htmlFor="reg-name"
          className="block text-[11px] font-medium tracking-[0.12em] text-foreground uppercase"
        >
          Full Name
        </label>
        <input
          id="reg-name"
          type="text"
          autoComplete="name"
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1.5 h-11 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="reg-email"
          className="block text-[11px] font-medium tracking-[0.12em] text-foreground uppercase"
        >
          Email Address
        </label>
        <input
          id="reg-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1.5 h-11 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="reg-phone"
          className="block text-[11px] font-medium tracking-[0.12em] text-foreground uppercase"
        >
          Mobile Number (Optional)
        </label>
        <input
          id="reg-phone"
          type="tel"
          autoComplete="tel"
          placeholder="10-digit Indian mobile"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="mt-1.5 h-11 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="reg-password"
          className="block text-[11px] font-medium tracking-[0.12em] text-foreground uppercase"
        >
          Password (min 10 chars)
        </label>
        <input
          id="reg-password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1.5 h-11 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
        />
      </div>

      <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Creating Account...
          </>
        ) : (
          "Create Account"
        )}
      </Button>
    </form>
  );
}
