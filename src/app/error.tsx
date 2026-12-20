"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled route error:", error.digest ?? "unknown");
  }, [error]);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-24">
      <div className="rounded-sm border border-border bg-card p-8">
        <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">Error</p>
        <h1 className="mt-3 text-2xl font-normal text-foreground">Unable to load this view</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          An unexpected error occurred. Please retry the request.
        </p>
        <div className="mt-6">
          <Button variant="outline" onClick={reset}>
            Try again
          </Button>
        </div>
      </div>
    </main>
  );
}
