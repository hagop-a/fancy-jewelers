/** Kept apart from the 3D code so pages can use it without loading three.js. */
export const METALS = ["yellow", "white", "rose"] as const;
export type Metal = (typeof METALS)[number];
export const isMetal = (value: unknown): value is Metal => METALS.includes(value as Metal);
