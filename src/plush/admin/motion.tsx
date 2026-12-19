import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { prefersReducedMotion } from "@/plush/core/view-transition";

// Motion helpers for the admin: a number that counts up to its value, used
// for the Overview totals. Styles for the rest of the admin's motion live in
// public/plush-admin.css ("motion" section).

const COUNT_MS = 900;

// useLayoutEffect runs before paint in the browser (so there's no flash of
// the final number), and is swapped for useEffect on the server.
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Shows `value` formatted by `format`, counting up from 0 the first time and
 * from the old value whenever it changes. Screen readers get the final value.
 */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  // The number actually on screen (starts at 0 so the first view counts up).
  // Animating from it, rather than from the last target, keeps a change
  // mid-count smooth and survives React running effects twice in dev.
  const onScreen = useRef(0);
  const frame = useRef<number | null>(null);

  useBrowserLayoutEffect(() => {
    const begin = onScreen.current;
    if (prefersReducedMotion() || begin === value) {
      onScreen.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / COUNT_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = t < 1 ? begin + (value - begin) * eased : value;
      onScreen.current = next;
      setShown(next);
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    setShown(begin);
    frame.current = requestAnimationFrame(step);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [value]);

  return (
    <>
      <span className="sr-only">{format(value)}</span>
      <span aria-hidden="true">{format(shown)}</span>
    </>
  );
}
