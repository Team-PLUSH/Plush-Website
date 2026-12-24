import type { Cleanup } from "../types";
import { mountCardTilt } from "./card-tilt";
import { mountHeroParallax } from "./hero-parallax";
import { mountKonami } from "./konami";
import { mountMotion } from "./motion";
import { mountPatInteractions } from "./pat";
import { mountRipples } from "./ripples";
import { mountRobotClips } from "./robot-clips";
import { mountSparkleTrail } from "./sparkle-trail";
import { mountStickerChat } from "./sticker-chat";
import { mountTrackRoadmap } from "./track-roadmap";

/** Layered polish on top of the ported Team PLUSH markup. */
export function initPlushEnhancements(): Cleanup {
  const cleanups: Cleanup[] = [
    mountSparkleTrail(),
    mountKonami(),
    mountCardTilt(),
    mountRipples(),
    mountHeroParallax(),
    mountPatInteractions(),
    mountTrackRoadmap(),
    mountStickerChat(),
    mountMotion(),
    mountRobotClips(),
  ];

  return () => cleanups.forEach((cleanup) => cleanup());
}
