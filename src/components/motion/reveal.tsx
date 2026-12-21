"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

interface RevealProps {
  children: ReactNode;
  delayMs?: number;
  className?: string;
}

/**
 * Lightweight IntersectionObserver reveal wrapper using GPU-composited opacity/transform.
 * Immediately reveals elements already near/above the fold and respects prefers-reduced-motion.
 */
export function Reveal({ children, delayMs = 0, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) {
      return;
    }

    if (
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const raf = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(raf);
    }

    // Reveal immediately if already in or just below the initial viewport to avoid contrast/LCP lag.
    if (node.getBoundingClientRect().top <= window.innerHeight * 1.05) {
      const raf = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: 0.06,
        rootMargin: "0px 0px -24px 0px",
      },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const style: CSSProperties | undefined =
    delayMs > 0 ? ({ "--hh-delay": `${delayMs}ms` } as CSSProperties) : undefined;

  return (
    <div
      ref={ref}
      data-reveal={visible ? "in" : "pending"}
      style={style}
      className={className ? `hh-reveal ${className}` : "hh-reveal"}
    >
      {children}
    </div>
  );
}
