import { clamp, lerp, track } from "@/lib/jewel/math";

const STEPS = 600;

/**
 * Shares the scroll out over an animation, so that a part where a lot happens can have more of it than one that holds still.
 * `weights` says how much each place gets, next to the others. Left out, it is even all the way.
 */
export function pace(weights?: readonly (readonly [number, number])[]) {
  const even = (x: number) => x;
  if (!weights) return { film: even, page: even };
  const weight = track(weights);
  const sum = [0];
  for (let i = 0; i < STEPS; i++) sum.push(sum[i] + weight((i + 0.5) / STEPS));
  const all = sum[STEPS];
  return {
    /** How far into the animation it is, for how far down the page we are. */
    film(page: number) {
      const want = clamp(page) * all;
      let low = 0, high = STEPS;
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (sum[middle] <= want) low = middle;
        else high = middle;
      }
      return (low + (want - sum[low]) / (sum[high] - sum[low])) / STEPS;
    },
    /** The other way round. */
    page(film: number) {
      const x = clamp(film) * STEPS, i = Math.min(STEPS - 1, Math.floor(x));
      return lerp(sum[i], sum[i + 1], x - i) / all;
    },
  };
}
