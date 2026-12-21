"use client";

import Image from "next/image";
import { Maximize2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { WatchImageDto } from "@/services/watch.service";

interface WatchGalleryProps {
  images: WatchImageDto[];
  title: string;
}

const MACRO_VIEWS = [
  { id: "full", label: "Full View", transform: "scale(1) translate(0%, 0%)", origin: "50% 50%" },
  {
    id: "dial",
    label: "Dial Detail",
    transform: "scale(2.05) translate(0%, 2%)",
    origin: "50% 50%",
  },
  {
    id: "case",
    label: "Case & Crown",
    transform: "scale(1.85) translate(-8%, 0%)",
    origin: "60% 50%",
  },
] as const;

export function WatchGallery({ images, title }: WatchGalleryProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeMacroId, setActiveMacroId] = useState<(typeof MACRO_VIEWS)[number]["id"]>("full");
  const [isHoverZooming, setIsHoverZooming] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const activeImage = images[selectedIndex] ?? images[0];
  const activeMacro = MACRO_VIEWS.find((v) => v.id === activeMacroId) ?? MACRO_VIEWS[0];

  useEffect(() => {
    if (!lightboxOpen) {
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setLightboxOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxOpen]);

  if (!activeImage) {
    return null;
  }

  function handleMouseMove(event: React.MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((event.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((event.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  }

  const imageStyle: React.CSSProperties = isHoverZooming
    ? {
        transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
        transform: "scale(2.1)",
      }
    : {
        transformOrigin: activeMacro.origin,
        transform: activeMacro.transform,
      };

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-sm border border-border bg-studio">
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          onMouseEnter={() => {
            if (activeMacroId === "full") {
              setIsHoverZooming(true);
            }
          }}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setIsHoverZooming(false)}
          aria-label={`Inspect ${title} in high-resolution zoom view`}
          className="group relative block aspect-[4/5] w-full cursor-zoom-in overflow-hidden bg-studio focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <Image
            key={activeImage.id}
            src={activeImage.url}
            alt={activeImage.altText}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 50vw"
            style={imageStyle}
            className="hh-fade-in object-cover object-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          />
          <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-2.5 py-1.5 text-[10px] font-medium tracking-[0.12em] text-foreground uppercase">
            <Maximize2 className="h-3 w-3" aria-hidden="true" />
            Zoom
          </span>
        </button>
      </div>

      {/* Macro focal view controls (always authentic to the active photograph) */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Inspection views">
        {images.length > 1 &&
          images.map((image, idx) => (
            <button
              key={image.id}
              type="button"
              onClick={() => {
                setSelectedIndex(idx);
                setActiveMacroId("full");
              }}
              aria-current={idx === selectedIndex ? "true" : undefined}
              className={`relative h-16 w-14 overflow-hidden rounded-sm border bg-studio ${
                idx === selectedIndex
                  ? "border-foreground"
                  : "border-border hover:border-foreground/50"
              }`}
            >
              <Image
                src={image.url}
                alt={image.altText}
                fill
                sizes="56px"
                className="object-cover"
              />
            </button>
          ))}

        {MACRO_VIEWS.map((view) => {
          const isActive = activeMacroId === view.id;
          return (
            <button
              key={view.id}
              type="button"
              onClick={() => {
                setActiveMacroId(view.id);
                setIsHoverZooming(false);
              }}
              aria-pressed={isActive}
              className={`h-9 rounded-sm border px-3 text-[11px] font-medium tracking-[0.1em] uppercase transition-colors ${
                isActive
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-muted-foreground hover:border-foreground hover:text-foreground"
              }`}
            >
              {view.label}
            </button>
          );
        })}
      </div>

      {/* Click-to-zoom modal */}
      {lightboxOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8">
          <div
            className="hh-backdrop-in fixed inset-0 bg-[#111111]/85"
            aria-hidden="true"
            onClick={() => setLightboxOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${title} magnified view`}
            className="hh-zoom-in relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-sm border border-border bg-card"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <p className="truncate font-serif text-sm text-foreground">{title}</p>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close zoom view"
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="relative aspect-[4/5] max-h-[80vh] w-full overflow-auto bg-studio">
              <Image
                src={activeImage.url}
                alt={activeImage.altText}
                fill
                sizes="100vw"
                className="object-contain p-4"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
