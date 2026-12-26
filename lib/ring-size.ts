/** US ring sizes by the width across the inside of the ring, in millimetres. */
const SMALLEST = 11.63;
const STEP = 0.8128;
export const widthOf = (size: number) => SMALLEST + STEP * size;

/** A bank card is the same width everywhere: 53.98 mm across its short side. */
export const CARD = 53.98;

/** The size on sale nearest to this one, going up when it falls between two. */
export function nearestSize(size: number, values: string[]): string | null {
  const sizes = values.filter((value) => Number.isFinite(Number(value)));
  return sizes.find((value) => Number(value) >= size - 0.13) ?? sizes.at(-1) ?? null;
}
