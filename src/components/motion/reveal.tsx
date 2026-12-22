"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

interface RevealProps {
  children: ReactNode;
  delayMs?: number;
  className?: string;
}

type RevealState = "pending" | "in" | "static";

/**
 * Lightweight IntersectionObserver reveal wrapper using GPU-composited opacity/transform.
 * Immediately renders elements already near/above the fold at full opacity and respects prefers-reduced-motion.
 */
export function Reveal({ children, delayMs = 0, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<RevealState>("pending");

  useEffect(() => {
    const node = ref.current;
    if (!node) {
      return;
    }

    if (
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      node.getBoundingClientRect().top <= window.innerHeight * 1.05
    ) {
      const raf = window.requestAnimationFrame(() => setState("static"));
      return () => window.cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setState("in");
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
      data-reveal={state}
      style={style}
      className={className ? `hh-reveal ${className}` : "hh-reveal"}
    >
      {children}
    </div>
  );
}
