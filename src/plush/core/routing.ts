import type { Cleanup } from "../types";
import { withViewTransition } from "./view-transition";

const HOME = "home";

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

let fadeObserver: IntersectionObserver | null = null;

/** Most steps in a reveal stagger, so a long list doesn't keep people waiting. */
const MAX_STAGGER = 7;

function triggerPageFades(page: HTMLElement) {
  fadeObserver?.disconnect();
  const fades = page.querySelectorAll<HTMLElement>(".fade");

  if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
    fades.forEach((el) => el.classList.add("in"));
    return;
  }

  fades.forEach((el) => {
    el.classList.remove("in");
    el.style.removeProperty("--fade-i");
    void el.offsetWidth;
  });

  fadeObserver = new IntersectionObserver(
    (entries) => {
      // Everything that comes into view together rises in one after another,
      // in reading order (top to bottom, then left to right).
      const arriving = entries
        .filter((entry) => entry.isIntersecting)
        .map((entry) => ({ el: entry.target as HTMLElement, box: entry.boundingClientRect }))
        .sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left);
      arriving.forEach(({ el }, i) => {
        el.style.setProperty("--fade-i", String(Math.min(i, MAX_STAGGER)));
        el.classList.add("in");
        fadeObserver?.unobserve(el);
      });
    },
    { threshold: 0.08, rootMargin: "0px 0px -40px 0px" },
  );

  fades.forEach((el) => fadeObserver?.observe(el));
}

function pageExists(pageId: string) {
  return Boolean(document.getElementById(`page-${pageId}`));
}

/** The raw fragment, decoded. A malformed one (e.g. "#%E0") is treated as no fragment. */
function readHash(): string {
  try {
    return decodeURIComponent(window.location.hash.replace(/^#\/?/, ""));
  } catch {
    return "";
  }
}

/** The page named in the URL hash ("#about" → "about"), or null when the hash isn't a page. */
function pageFromHash(): string | null {
  const id = readHash();
  return id && pageExists(id) ? id : null;
}

/** Id of the page on screen right now ("home", "about", …). */
function currentPage(): string {
  return document.querySelector<HTMLElement>(".page.active")?.id.replace(/^page-/, "") ?? HOME;
}

/**
 * Which page a history entry belongs to: the page in its hash, else the page
 * recorded in its state (in-page fragments such as the skip link), else the
 * page that contains the fragment's target. Null when none of those apply.
 */
function pageForEntry(state: unknown): string | null {
  const fromHash = pageFromHash();
  if (fromHash) return fromHash;
  const recorded = (state as { page?: unknown } | null)?.page;
  if (typeof recorded === "string" && pageExists(recorded)) return recorded;
  const fragment = readHash();
  if (!fragment) return HOME;
  const owner = document.getElementById(fragment)?.closest<HTMLElement>(".page");
  return owner ? owner.id.replace(/^page-/, "") : null;
}

export function navigate(
  pageId: string,
  options: { push?: boolean; focus?: boolean; animate?: boolean } = {},
) {
  const target = document.getElementById(`page-${pageId}`);
  if (!target) return;

  // Page changes the visitor asked for cross-fade as a view transition; the
  // page's own CSS entrance is turned off then so the two don't stack.
  // (withViewTransition applies the change directly when it can't animate.)
  let transition: ReturnType<typeof withViewTransition> = null;
  if (options.animate)
    transition = withViewTransition(() => showPage(target, pageId, options), "page");
  else showPage(target, pageId, options);

  // Move focus to the new content so keyboard and screen-reader users land on
  // the page they just opened, not on the link they clicked in the old one.
  if (options.focus) {
    const focusMain = () => document.getElementById("site-main")?.focus({ preventScroll: true });
    if (transition) void transition.finished.finally(focusMain);
    else focusMain();
  }
}

function showPage(
  target: HTMLElement,
  pageId: string,
  options: { push?: boolean; animate?: boolean },
) {
  document
    .querySelectorAll<HTMLElement>(".page")
    .forEach((page) => page.classList.remove("active"));
  document.querySelectorAll<HTMLAnchorElement>(".nav-links a[data-page]").forEach((link) => {
    const isCurrent = link.dataset.page === pageId;
    link.classList.toggle("active", isCurrent);
    if (isCurrent) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  target.classList.toggle(
    "no-enter",
    Boolean(options.animate) && document.documentElement.dataset.vt === "page",
  );
  target.classList.add("active");

  if (options.push) {
    const url = pageId === HOME ? window.location.pathname : `#${pageId}`;
    if (url !== `${window.location.pathname}${window.location.hash}`) {
      window.history.pushState({ page: pageId }, "", url);
    }
  }

  window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  triggerPageFades(target);
}

export function mountRouting(): Cleanup {
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const trigger = (event.target as HTMLElement).closest<HTMLElement>("[data-page]");
    const pageId = trigger?.dataset.page;
    if (!pageId || !pageExists(pageId)) return;

    event.preventDefault();
    navigate(pageId, { push: true, focus: true, animate: true });
  };

  const onPopState = (event: PopStateEvent) => {
    const page = pageForEntry(event.state);
    if (!page || page === currentPage()) return;
    navigate(page, { focus: true, animate: true });
  };

  // Following an in-page fragment (like the "#site-main" skip link) adds a
  // history entry the router didn't create. Record which page was showing,
  // so pressing Back to that entry later brings the right page back.
  const onHashChange = () => {
    if (pageFromHash()) return;
    const state = window.history.state as Record<string, unknown> | null;
    window.history.replaceState({ ...state, page: currentPage() }, "");
  };

  document.addEventListener("click", onClick);
  window.addEventListener("popstate", onPopState);
  window.addEventListener("hashchange", onHashChange);

  // Deep links: frc11005.ca/#sponsors opens the sponsors page directly.
  const initial = pageFromHash();
  if (initial && initial !== HOME) {
    navigate(initial);
  } else {
    const active = document.querySelector<HTMLElement>(".page.active");
    if (active) triggerPageFades(active);
  }

  return () => {
    fadeObserver?.disconnect();
    document.removeEventListener("click", onClick);
    window.removeEventListener("popstate", onPopState);
    window.removeEventListener("hashchange", onHashChange);
  };
}
