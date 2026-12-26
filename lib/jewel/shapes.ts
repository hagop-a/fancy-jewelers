/** Length of each cut against a width of 1, for sizing its drawing. Matches lib/jewel/cuts.ts. */
import type { Cut } from "./cuts";

export const CUT_NAMES: readonly Cut[] = ["round", "oval", "cushion", "pear", "marquise", "emerald"];
export const CUT_RATIO: Record<Cut, number> = {
  round: 1, oval: 1.38, cushion: 1.1, pear: 1.85, marquise: 1.95, emerald: 1.38,
};
