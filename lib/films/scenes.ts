import type { FilmId } from ".";
import type { FilmSceneClass } from "./scene";

/** Each animation is fetched by itself, when it is about to be shown. */
export const loadScene: Record<FilmId, () => Promise<FilmSceneClass>> = {
  bench: () => import("@/lib/jewel/story").then((m) => m.RingStory),
  swarm: () => import("./swarm").then((m) => m.Swarm),
  light: () => import("./light").then((m) => m.Light),
  line: () => import("./line").then((m) => m.Line),
};
