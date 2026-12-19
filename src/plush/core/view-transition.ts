// Small wrapper around the browser's View Transitions API, shared by the
// homepage (page changes, theme switch) and the admin (theme switch).
// Browsers without the API, and people who ask for reduced motion, just get
// the change applied straight away.

type ViewTransitionLike = { ready: Promise<void>; finished: Promise<void> };
type DocWithTransitions = Document & {
  startViewTransition?: (update: () => void) => ViewTransitionLike;
};

export type TransitionKind = "page" | "theme";

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function canTransition(): boolean {
  return (
    typeof document !== "undefined" &&
    typeof (document as DocWithTransitions).startViewTransition === "function" &&
    !prefersReducedMotion()
  );
}

/**
 * Runs `update` inside a view transition. While it runs, <html> carries
 * data-vt="<kind>" so the CSS can style that kind of transition.
 * Returns null when the change was applied without one.
 */
export function withViewTransition(
  update: () => void,
  kind: TransitionKind,
): ViewTransitionLike | null {
  if (!canTransition()) {
    update();
    return null;
  }
  const root = document.documentElement;
  root.dataset.vt = kind;
  const transition = (document as DocWithTransitions).startViewTransition!(update);
  transition.finished
    .catch(() => undefined)
    .finally(() => {
      if (root.dataset.vt === kind) delete root.dataset.vt;
    });
  return transition;
}

/**
 * Switches light/dark with the new theme spreading out in a circle from
 * `origin` (usually the toggle button's centre).
 */
export function switchThemeWithReveal(update: () => void, origin?: { x: number; y: number }) {
  const transition = withViewTransition(update, "theme");
  if (!transition) return;
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? 0;
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  transition.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: 560,
          easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => undefined);
}

/** The centre of an element, for switchThemeWithReveal. */
export function centreOf(el: Element | null): { x: number; y: number } | undefined {
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
