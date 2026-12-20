export default function CatalogLoading() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="mb-8 border-b border-border pb-6">
        <div className="h-3 w-48 animate-pulse rounded-sm bg-muted" />
        <div className="mt-3 h-9 w-72 animate-pulse rounded-sm bg-muted" />
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="hidden lg:col-span-3 lg:block">
          <div className="h-96 animate-pulse rounded-sm border border-border bg-card" />
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-9 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="overflow-hidden rounded-sm border border-border bg-card">
              <div className="aspect-[4/5] animate-pulse bg-muted" />
              <div className="space-y-2 p-4">
                <div className="h-3 w-16 animate-pulse rounded-sm bg-muted" />
                <div className="h-5 w-3/4 animate-pulse rounded-sm bg-muted" />
                <div className="h-4 w-24 animate-pulse rounded-sm bg-muted" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
