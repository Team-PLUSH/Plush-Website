import { prefersReducedMotion } from "../core/view-transition";
import type { Cleanup } from "../types";

// Motion polish for the homepage: count-up stats, a sliding underline under
// the active nav link, a soft shadow on the nav once the page scrolls, and
// photos that fade in as they load. Styles live in public/plush-motion.css.
// Everything here is skipped for people who ask for reduced motion.

export function mountMotion(): Cleanup {
  if (prefersReducedMotion()) return () => {};
  const cleanups = [mountCountUp(), mountNavIndicator(), mountScrolledNav(), mountImageFade()];
  return () => cleanups.forEach((cleanup) => cleanup());
}

// ---- Count-up stats --------------------------------------------------------

/** "≈45" → ["≈", 45, ""], "20+" → ["", 20, "+"]. Years and words aren't counted. */
const COUNTABLE = /^(\D{0,2})(\d{1,3})(\+?)$/;
const COUNT_MS = 1100;

function mountCountUp(): Cleanup {
  if (typeof IntersectionObserver === "undefined") return () => {};
  const cells = [
    ...document.querySelectorAll<HTMLElement>(".hero-stats dd, .facts dd, .metrics dd"),
  ].filter((el) => COUNTABLE.test(el.textContent?.trim() ?? ""));
  const frames = new Set<number>();

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        countUp(entry.target as HTMLElement, frames);
      }
    },
    { threshold: 0.6 },
  );

  for (const cell of cells) {
    const text = cell.textContent!.trim();
    // Screen readers get the real value; the moving digits are hidden from them.
    cell.textContent = "";
    const real = document.createElement("span");
    real.className = "visually-hidden";
    real.textContent = text;
    const shown = document.createElement("span");
    shown.setAttribute("aria-hidden", "true");
    shown.dataset.countTo = text;
    shown.textContent = text;
    cell.append(real, shown);
    observer.observe(cell);
  }

  return () => {
    observer.disconnect();
    frames.forEach((id) => cancelAnimationFrame(id));
  };
}

function countUp(cell: HTMLElement, frames: Set<number>) {
  const shown = cell.querySelector<HTMLElement>("[data-count-to]");
  const match = shown?.dataset.countTo?.match(COUNTABLE);
  if (!shown || !match) return;
  const [, before, digits, after] = match;
  const target = Number(digits);
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / COUNT_MS);
    const eased = 1 - Math.pow(1 - t, 3);
    shown.textContent = `${before}${Math.round(target * eased)}${after}`;
    if (t < 1) frames.add(requestAnimationFrame(step));
  };
  frames.add(requestAnimationFrame(step));
}

// ---- Sliding nav underline -------------------------------------------------

function mountNavIndicator(): Cleanup {
  const nav = document.querySelector<HTMLElement>(".site-topbar nav");
  const links = document.querySelector<HTMLElement>(".nav-links");
  if (!nav || !links) return () => {};

  const bar = document.createElement("span");
  bar.className = "nav-indicator";
  bar.setAttribute("aria-hidden", "true");
  nav.append(bar);
  links.classList.add("has-indicator");

  const place = () => {
    const active = links.querySelector<HTMLElement>("a.active");
    if (!active || active.offsetParent === null) {
      bar.classList.remove("is-on");
      return;
    }
    const navBox = nav.getBoundingClientRect();
    const box = active.getBoundingClientRect();
    const inset = 11; // matches the link's horizontal padding (0.7rem)
    bar.style.setProperty("--x", `${box.left - navBox.left + inset}px`);
    bar.style.setProperty("--y", `${box.bottom - navBox.top - 6}px`);
    bar.style.setProperty("--w", `${Math.max(0, box.width - inset * 2)}px`);
    if (!bar.classList.contains("is-on")) {
      // First placement: jump there, then fade in. Later changes slide.
      void bar.offsetWidth;
      bar.classList.add("is-on");
    }
  };

  // The router toggles .active on the links; follow it.
  const watcher = new MutationObserver(place);
  watcher.observe(links, { subtree: true, attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", place);
  void document.fonts?.ready.then(place);
  place();

  return () => {
    watcher.disconnect();
    window.removeEventListener("resize", place);
    links.classList.remove("has-indicator");
    bar.remove();
  };
}

// ---- Nav shadow once scrolled ----------------------------------------------

function mountScrolledNav(): Cleanup {
  const bar = document.querySelector<HTMLElement>(".site-topbar");
  if (!bar) return () => {};
  const update = () => bar.classList.toggle("is-scrolled", window.scrollY > 8);
  window.addEventListener("scroll", update, { passive: true });
  update();
  return () => window.removeEventListener("scroll", update);
}

// ---- Photos fade in as they load -------------------------------------------

function mountImageFade(): Cleanup {
  const pending = [...document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')].filter(
    (img) => !img.complete,
  );
  const done = (event: Event) => (event.target as HTMLElement).classList.remove("img-pending");
  for (const img of pending) {
    img.classList.add("img-pending");
    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", done, { once: true });
  }
  return () => {
    for (const img of pending) {
      img.removeEventListener("load", done);
      img.removeEventListener("error", done);
      img.classList.remove("img-pending");
    }
  };
}
