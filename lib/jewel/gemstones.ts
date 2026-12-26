/** Stones a piece can be set with. Kept apart from the 3D code so forms can use the list alone. */
export const GEMSTONES = [
  "diamond", "sapphire", "ruby", "emerald", "amethyst", "aquamarine", "garnet", "peridot", "tourmaline", "citrine",
] as const;
export type Gemstone = (typeof GEMSTONES)[number];
export const isGemstone = (value: unknown): value is Gemstone => GEMSTONES.includes(value as Gemstone);

export const GEMSTONE_LABEL: Record<Gemstone, string> = {
  diamond: "Diamond",
  sapphire: "Sapphire",
  ruby: "Ruby",
  emerald: "Emerald",
  amethyst: "Amethyst",
  aquamarine: "Aquamarine",
  garnet: "Garnet",
  peridot: "Peridot",
  tourmaline: "Pink tourmaline",
  citrine: "Citrine",
};
