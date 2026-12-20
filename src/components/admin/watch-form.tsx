"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { Loader2, Star, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { AdminWatchDto } from "@/services/admin.service";

const MOVEMENTS = [
  { value: "AUTOMATIC", label: "Automatic" },
  { value: "MANUAL_WIND", label: "Manual Wind" },
  { value: "SPRING_DRIVE", label: "Spring Drive" },
  { value: "QUARTZ", label: "Quartz" },
  { value: "SOLAR", label: "Solar" },
] as const;

const STRAPS = [
  { value: "STAINLESS_STEEL", label: "Stainless Steel" },
  { value: "LEATHER", label: "Leather" },
  { value: "RUBBER", label: "Rubber" },
  { value: "TITANIUM", label: "Titanium" },
  { value: "GOLD", label: "Gold" },
  { value: "FABRIC", label: "Fabric" },
  { value: "CERAMIC", label: "Ceramic" },
] as const;

const GENDERS = [
  { value: "MENS", label: "Men" },
  { value: "WOMENS", label: "Women" },
  { value: "UNISEX", label: "Unisex" },
] as const;

export function AdminWatchForm({ existingWatch }: { existingWatch?: AdminWatchDto }) {
  const router = useRouter();
  const isEdit = Boolean(existingWatch);

  const [brand, setBrand] = useState(existingWatch?.brand ?? "");
  const [name, setName] = useState(existingWatch?.name ?? "");
  const [slug, setSlug] = useState(existingWatch?.slug ?? "");
  const [sku, setSku] = useState(existingWatch?.sku ?? "");
  const [referenceNumber, setReferenceNumber] = useState(existingWatch?.referenceNumber ?? "");
  const [description, setDescription] = useState(existingWatch?.description ?? "");
  const [movement, setMovement] = useState(existingWatch?.movement ?? "AUTOMATIC");
  const [caliber, setCaliber] = useState(existingWatch?.caliber ?? "");
  const [powerReserveHours, setPowerReserveHours] = useState(
    existingWatch?.powerReserveHours?.toString() ?? "",
  );
  const [caseSizeMm, setCaseSizeMm] = useState(existingWatch?.caseSizeMm?.toString() ?? "39.0");
  const [caseMaterial, setCaseMaterial] = useState(
    existingWatch?.caseMaterial ?? "Stainless Steel",
  );
  const [strapMaterial, setStrapMaterial] = useState(
    existingWatch?.strapMaterial ?? "STAINLESS_STEEL",
  );
  const [crystalType, setCrystalType] = useState(existingWatch?.crystalType ?? "Sapphire");
  const [dialColor, setDialColor] = useState(existingWatch?.dialColor ?? "");
  const [waterResistanceM, setWaterResistanceM] = useState(
    existingWatch?.waterResistanceM?.toString() ?? "100",
  );
  const [gender, setGender] = useState(existingWatch?.gender ?? "MENS");
  const [mrpRupees, setMrpRupees] = useState(
    existingWatch ? Math.round(existingWatch.mrpPaise / 100).toString() : "",
  );
  const [sellingRupees, setSellingRupees] = useState(
    existingWatch ? Math.round(existingWatch.sellingPricePaise / 100).toString() : "",
  );
  const [stockQty, setStockQty] = useState(existingWatch?.stockQty?.toString() ?? "0");
  const [isActive, setIsActive] = useState(existingWatch?.isActive ?? true);
  const [isFeatured, setIsFeatured] = useState(existingWatch?.isFeatured ?? false);

  const [images, setImages] = useState(existingWatch?.images ?? []);
  const [initialImageUrl, setInitialImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function handleFileUpload(file: File | undefined) {
    if (!file) {
      return;
    }
    setMessage(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const uploadRes = await fetch("/api/admin/uploads", { method: "POST", body: formData });
      const uploadJson = (await uploadRes.json()) as {
        url?: string;
        error?: { message?: string };
      };
      if (!uploadRes.ok || !uploadJson.url) {
        setMessage({ type: "err", text: uploadJson.error?.message ?? "Image upload failed." });
        return;
      }

      if (existingWatch) {
        const attachRes = await fetch(`/api/admin/watches/${existingWatch.id}/images`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: uploadJson.url,
            altText: `${brand || existingWatch.brand} ${name || existingWatch.name}`,
            isPrimary: images.length === 0,
          }),
        });
        const attachJson = (await attachRes.json()) as {
          image?: AdminWatchDto["images"][number];
          error?: { message?: string };
        };
        if (!attachRes.ok || !attachJson.image) {
          setMessage({
            type: "err",
            text: attachJson.error?.message ?? "Uploaded image could not be attached.",
          });
          return;
        }
        setImages((prev) => [...prev, attachJson.image!]);
        setMessage({ type: "ok", text: "Image uploaded and attached." });
      } else {
        setInitialImageUrl(uploadJson.url);
        setMessage({ type: "ok", text: "Image uploaded. It will be attached on save." });
      }
    } catch {
      setMessage({ type: "err", text: "Network error while uploading image." });
    } finally {
      setUploading(false);
    }
  }

  async function setPrimaryImage(imageId: string) {
    if (!existingWatch) return;
    setMessage(null);
    const res = await fetch(`/api/admin/watches/${existingWatch.id}/images/${imageId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPrimary: true }),
    });
    if (res.ok) {
      setImages((prev) => prev.map((img) => ({ ...img, isPrimary: img.id === imageId })));
      setMessage({ type: "ok", text: "Primary image updated." });
    }
  }

  async function deleteImage(imageId: string) {
    if (!existingWatch) return;
    setMessage(null);
    const res = await fetch(`/api/admin/watches/${existingWatch.id}/images/${imageId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setImages((prev) => prev.filter((img) => img.id !== imageId));
      setMessage({ type: "ok", text: "Image removed." });
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setMessage(null);
    setSaving(true);

    const mrpPaise = Math.round(Number(mrpRupees) * 100);
    const sellingPricePaise = Math.round(Number(sellingRupees) * 100);

    try {
      const payload = {
        brand: brand.trim(),
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        sku: sku.trim().toUpperCase(),
        referenceNumber: referenceNumber.trim(),
        description: description.trim(),
        movement,
        caliber: caliber.trim() || null,
        powerReserveHours: powerReserveHours.trim() ? Number(powerReserveHours) : null,
        caseSizeMm: Number(caseSizeMm),
        caseMaterial: caseMaterial.trim() || null,
        strapMaterial,
        crystalType: crystalType.trim() || null,
        dialColor: dialColor.trim() || null,
        waterResistanceM: Number(waterResistanceM),
        gender,
        mrpPaise,
        sellingPricePaise,
        stockQty: Math.trunc(Number(stockQty)),
        isActive,
        isFeatured,
        ...(!isEdit && initialImageUrl
          ? {
              initialImageUrl,
              initialImageAlt: `${brand.trim()} ${name.trim()}`,
            }
          : {}),
      };

      const res = await fetch(
        isEdit ? `/api/admin/watches/${existingWatch!.id}` : "/api/admin/watches",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      const json = (await res.json()) as {
        watch?: AdminWatchDto;
        error?: { message?: string; issues?: { field: string; message: string }[] };
      };
      if (!res.ok || !json.watch) {
        const firstIssue = json.error?.issues?.[0];
        setMessage({
          type: "err",
          text: firstIssue
            ? `${firstIssue.field}: ${firstIssue.message}`
            : (json.error?.message ?? "Save failed."),
        });
        return;
      }

      if (!isEdit) {
        router.push(`/admin/catalog/${json.watch.id}`);
        router.refresh();
      } else {
        setMessage({ type: "ok", text: "Timepiece details saved." });
        router.refresh();
      }
    } catch {
      setMessage({ type: "err", text: "Network error while saving timepiece." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      {message && (
        <div
          role={message.type === "err" ? "alert" : "status"}
          className={`rounded-sm border px-4 py-3 text-xs ${
            message.type === "err"
              ? "border-foreground/30 bg-muted text-foreground"
              : "border-accent/60 bg-card text-foreground"
          }`}
        >
          {message.text}
        </div>
      )}

      <section className="rounded-sm border border-border bg-card p-6">
        <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Core Identity &amp; Pricing
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Brand
            </label>
            <input
              required
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Model Name
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Reference Number
            </label>
            <input
              required
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              URL Slug
            </label>
            <input
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="brand-model-ref"
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              SKU
            </label>
            <input
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="OMG-12345"
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm uppercase focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Stock Quantity
            </label>
            <input
              type="number"
              min={0}
              required
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm tabular-nums focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              MRP (&#8377; INR)
            </label>
            <input
              type="number"
              min={1}
              required
              value={mrpRupees}
              onChange={(e) => setMrpRupees(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm tabular-nums focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Selling Price (&#8377; INR)
            </label>
            <input
              type="number"
              min={1}
              required
              value={sellingRupees}
              onChange={(e) => setSellingRupees(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm tabular-nums focus:border-foreground focus:outline-none"
            />
          </div>
          <div className="flex items-end gap-5 pb-2">
            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-[#111111]"
              />
              Active
            </label>
            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="accent-[#111111]"
              />
              Featured
            </label>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Description
            </label>
            <textarea
              required
              minLength={10}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2 text-sm focus:border-foreground focus:outline-none"
            />
          </div>
        </div>
      </section>

      <section className="rounded-sm border border-border bg-card p-6">
        <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
          Horology Specifications
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Movement
            </label>
            <select
              value={movement}
              onChange={(e) => setMovement(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            >
              {MOVEMENTS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Caliber
            </label>
            <input
              value={caliber}
              onChange={(e) => setCaliber(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Power Reserve (hrs)
            </label>
            <input
              type="number"
              min={0}
              value={powerReserveHours}
              onChange={(e) => setPowerReserveHours(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm tabular-nums focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Case Size (mm)
            </label>
            <input
              type="number"
              step="0.1"
              min={15}
              max={65}
              required
              value={caseSizeMm}
              onChange={(e) => setCaseSizeMm(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm tabular-nums focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Case Material
            </label>
            <input
              value={caseMaterial}
              onChange={(e) => setCaseMaterial(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Strap Material
            </label>
            <select
              value={strapMaterial}
              onChange={(e) => setStrapMaterial(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            >
              {STRAPS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Crystal
            </label>
            <input
              value={crystalType}
              onChange={(e) => setCrystalType(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Dial Color
            </label>
            <input
              value={dialColor}
              onChange={(e) => setDialColor(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Water Resistance (m)
            </label>
            <input
              type="number"
              min={0}
              required
              value={waterResistanceM}
              onChange={(e) => setWaterResistanceM(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm tabular-nums focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Gender
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-foreground focus:outline-none"
            >
              {GENDERS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="rounded-sm border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Photography
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              JPEG, PNG, or WebP up to 5 MB. Validated by magic bytes on the server.
            </p>
          </div>
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-sm border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted">
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {uploading ? "Uploading..." : "Upload Image"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => void handleFileUpload(e.target.files?.[0])}
            />
          </label>
        </div>

        {!isEdit && initialImageUrl && (
          <div className="mt-4 flex items-center gap-3 rounded-sm border border-border bg-background p-3">
            <div className="relative h-20 w-16 overflow-hidden rounded-sm border border-border bg-studio">
              <Image
                src={initialImageUrl}
                alt="Uploaded preview"
                fill
                sizes="64px"
                className="object-cover"
              />
            </div>
            <p className="text-xs text-muted-foreground">Ready to attach as primary photo.</p>
          </div>
        )}

        {isEdit && images.length > 0 && (
          <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {images.map((img) => (
              <li
                key={img.id}
                className="overflow-hidden rounded-sm border border-border bg-background"
              >
                <div className="relative aspect-[4/5] bg-studio">
                  <Image
                    src={img.url}
                    alt={img.altText}
                    fill
                    sizes="200px"
                    className="object-cover"
                  />
                </div>
                <div className="flex items-center justify-between gap-1 p-2">
                  <button
                    type="button"
                    onClick={() => void setPrimaryImage(img.id)}
                    className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[10px] font-medium uppercase ${
                      img.isPrimary
                        ? "text-accent-text"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Star className="h-3 w-3" aria-hidden="true" />
                    {img.isPrimary ? "Primary" : "Set Primary"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteImage(img.id)}
                    aria-label="Remove image"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button type="button" variant="outline" onClick={() => router.push("/admin/catalog")}>
          Back to Catalog
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Saving...
            </>
          ) : isEdit ? (
            "Save Changes"
          ) : (
            "Create Timepiece"
          )}
        </Button>
      </div>
    </form>
  );
}
