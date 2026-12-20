"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#F8F7F4] p-6 font-sans text-[#111111]">
        <div className="w-full max-w-md rounded-sm border border-[#E6E3DC] bg-white p-8">
          <p className="text-xs tracking-[0.2em] text-[#5C5B57] uppercase">Application Error</p>
          <h1 className="mt-3 font-serif text-2xl font-normal">Something went wrong</h1>
          <p className="mt-3 text-sm leading-relaxed text-[#5C5B57]">
            The application encountered an unexpected issue.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 inline-flex h-9 items-center justify-center rounded-sm border border-[#111111] px-4 text-xs tracking-[0.12em] uppercase transition-colors hover:bg-[#111111] hover:text-[#F8F7F4] focus-visible:ring-2 focus-visible:ring-[#A6894C] focus-visible:outline-none"
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
