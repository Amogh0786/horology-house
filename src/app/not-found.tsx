import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-24">
      <div className="rounded-sm border border-border bg-card p-8">
        <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">404</p>
        <h1 className="mt-3 text-2xl font-normal text-foreground">Page not found</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The requested page does not exist.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-9 items-center justify-center rounded-sm border border-foreground px-4 text-xs tracking-[0.12em] text-foreground uppercase transition-colors hover:bg-foreground hover:text-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Return home
        </Link>
      </div>
    </main>
  );
}
