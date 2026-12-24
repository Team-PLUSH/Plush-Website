import { prefersReducedMotion } from "../core/view-transition";
import type { Cleanup } from "../types";

/**
 * Robot clips on the Robots page: muted loops that play while they're on
 * screen and stop when they aren't, each with its own pause button. Nothing
 * downloads until a clip is first played. People who ask for reduced motion
 * get the still poster and can press play themselves.
 */
export function mountRobotClips(): Cleanup {
  const cleanups = [...document.querySelectorAll<HTMLElement>("[data-clip]")].map(mountClip);
  return () => cleanups.forEach((cleanup) => cleanup());
}

function mountClip(frame: HTMLElement): Cleanup {
  const video = frame.querySelector("video");
  const button = frame.querySelector<HTMLButtonElement>(".clip-toggle");
  if (!video || !button) return () => {};

  const label = button.dataset.label ?? "video";
  let wantsPlay = !prefersReducedMotion();

  // The browser can refuse to autoplay (e.g. low power mode). The poster and
  // the play button stay up, so there is nothing to recover from.
  const play = () => void video.play().catch(showState);
  const showState = () => {
    frame.classList.toggle("is-playing", !video.paused);
    button.setAttribute("aria-label", `${video.paused ? "Play" : "Pause"} ${label}`);
  };
  const onClick = () => {
    wantsPlay = video.paused;
    if (wantsPlay) play();
    else video.pause();
  };

  button.addEventListener("click", onClick);
  video.addEventListener("play", showState);
  video.addEventListener("pause", showState);
  showState();

  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver(
      (entries) => {
        const visible = entries[entries.length - 1].isIntersecting;
        if (!visible) video.pause();
        else if (wantsPlay) play();
      },
      { threshold: 0.35 },
    );
    observer.observe(video);
  }

  return () => {
    observer?.disconnect();
    button.removeEventListener("click", onClick);
    video.removeEventListener("play", showState);
    video.removeEventListener("pause", showState);
    video.pause();
  };
}
