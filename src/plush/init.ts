import { mountCountdown } from "./core/countdown";
import { mountCursor } from "./core/cursor";
import { mountMascots } from "./core/mascots";
import { mountMobileNav } from "./core/mobile-nav";
import { mountNewsletter } from "./core/newsletter";
import { mountReachMap } from "./core/reach-map";
import { mountRouting } from "./core/routing";
import { mountTheme } from "./core/theme";
import { initPlushEnhancements } from "./enhancements";
import type { Cleanup } from "./types";

/**
 * Start one feature in isolation: if it throws, log it and carry on, so a bug
 * in one part (say, the map) can't stop the nav, menu or newsletter from working.
 */
function safeMount(name: string, mount: () => Cleanup): Cleanup {
  try {
    return mount();
  } catch (error) {
    console.error(`[plush] ${name} failed to start`, error);
    return () => {};
  }
}

/** Boot the ported Team PLUSH site after markup is in the DOM. */
export function initPlushSite(): Cleanup {
  const cleanups: Cleanup[] = [
    safeMount("routing", mountRouting),
    safeMount("mobile nav", mountMobileNav),
    safeMount("newsletter", mountNewsletter),
    safeMount("theme", mountTheme),
    safeMount("cursor", mountCursor),
    safeMount("mascots", mountMascots),
    safeMount("countdown", mountCountdown),
    safeMount("reach map", mountReachMap),
    safeMount("enhancements", initPlushEnhancements),
  ];

  return () => cleanups.forEach((cleanup) => cleanup());
}
