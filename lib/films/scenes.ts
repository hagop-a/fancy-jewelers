import type { FilmId } from ".";
import type { FilmSceneClass } from "./scene";

/** Each animation is fetched by itself, when it is about to be shown. */
export const loadScene: Record<FilmId | "story", () => Promise<FilmSceneClass>> = {
  bench: () => import("@/lib/jewel/story").then((m) => m.RingStory),
  swarm: () => import("./swarm").then((m) => m.Swarm),
  light: () => import("./light").then((m) => m.Light),
  line: () => import("./line").then((m) => m.Line),
  bloom: () => import("./bloom").then((m) => m.Bloom),
  skyline: () => import("./skyline").then((m) => m.Skyline),
  molten: () => import("./molten").then((m) => m.Molten),
  parts: () => import("./parts").then((m) => m.Parts),
  pour: () => import("./pour").then((m) => m.Pour),
  letters: () => import("./letters").then((m) => m.Letters),
  liquid: () => import("./liquid").then((m) => m.Liquid),
  orbit: () => import("./orbit").then((m) => m.Orbit),
  dream: () => import("./dream").then((m) => m.Dream),
  story: () => import("./story").then((m) => m.Story),
};
