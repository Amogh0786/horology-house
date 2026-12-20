import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminWatchForm } from "@/components/admin/watch-form";
import { NotFoundError } from "@/lib/errors";
import { getWatchForAdmin } from "@/services/admin.service";
import { uuidParamSchema } from "@/validators/admin.validator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Edit Timepiece | Admin",
};

export default async function AdminEditWatchPage({ params }: { params: Promise<{ id: string }> }) {
  const parsed = uuidParamSchema.safeParse(await params);
  if (!parsed.success) {
    notFound();
  }

  let watch;
  try {
    watch = await getWatchForAdmin(parsed.data.id);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <Link
            href="/admin/catalog"
            className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase hover:text-foreground"
          >
            &larr; Back to Catalog
          </Link>
          <h1 className="mt-2 font-serif text-3xl font-normal text-foreground">
            {watch.brand} {watch.name}
          </h1>
        </div>
        <Link
          href={`/watches/${watch.slug}`}
          className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          View Live PDP
        </Link>
      </div>
      <AdminWatchForm existingWatch={watch} />
    </div>
  );
}
