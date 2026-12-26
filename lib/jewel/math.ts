export const TAU = Math.PI * 2;

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Progress of `x` through the range a..b, clamped to 0..1. */
export const span = (x: number, a: number, b: number) => clamp((x - a) / (b - a));

export const smooth = (t: number) => t * t * (3 - 2 * t);
export const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** A bump that rises from a to b and falls again from c to d. */
export const pulse = (x: number, a: number, b: number, c: number, d: number) =>
  smooth(span(x, a, b)) * (1 - smooth(span(x, c, d)));

/**
 * A value keyed to scroll progress. Uses monotone cubic interpolation, so it
 * passes through every key without overshooting and without stopping at each one.
 */
export function track(keys: ReadonlyArray<readonly [number, number]>) {
  const n = keys.length;
  const slope: number[] = [];
  const tangent: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    slope.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  }
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1) tangent.push(0);
    else if (slope[i - 1] * slope[i] <= 0) tangent.push(0);
    else tangent.push((2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i]));
  }
  return (x: number) => {
    if (x <= keys[0][0]) return keys[0][1];
    if (x >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (x > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0];
    const t = (x - keys[i][0]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * keys[i][1] +
      (t3 - 2 * t2 + t) * h * tangent[i] +
      (-2 * t3 + 3 * t2) * keys[i + 1][1] +
      (t3 - t2) * h * tangent[i + 1]
    );
  };
}
