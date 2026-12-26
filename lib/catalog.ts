import { asset } from "./base";
import type { Cut } from "./jewel/cuts";
import type { Metal } from "./jewel/metals";
import { lettersIn, type Band, type Finish } from "./jewel/names";

export { isMetal, METALS, type Metal } from "./jewel/metals";

/**
 * SAMPLE CATALOG. The kinds of pieces come from the shop's Instagram, but the
 * names, details and prices are placeholders. Once these are real, set
 * CATALOG_IS_SAMPLE to false and the notices across the shop disappear.
 */
export const CATALOG_IS_SAMPLE = true;

export const KINDS = ["rings", "pendants", "chains", "bracelets", "earrings"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABEL: Record<Kind, string> = {
  rings: "Rings",
  pendants: "Pendants",
  chains: "Chains",
  bracelets: "Bracelets",
  earrings: "Earrings",
};

export const METAL_LABEL: Record<Metal, string> = {
  yellow: "Yellow gold",
  white: "White gold",
  rose: "Rose gold",
};

export const CUT_LABEL: Record<Cut, string> = {
  round: "Round",
  oval: "Oval",
  cushion: "Cushion",
  pear: "Pear",
  marquise: "Marquise",
  emerald: "Emerald",
};

export type Choice = { label: string; values: string[]; initial: string };

export type Product = {
  slug: string;
  name: string;
  kind: Kind;
  cut?: Cut;
  /** In whole US dollars. */
  price: number;
  /** What a band set with small diamonds adds. Leave out if the piece doesn't come that way. */
  diamondBand?: number;
  /** The price as polished gold with no stones, for pieces that come either way. */
  polished?: number;
  /** For names: how many letters the price covers, and what each one after that adds. */
  letters?: { included: number; each: number };
  description: string;
  details: string[];
  choice?: Choice;
  /** Optional real photo in /public. Replaces the rendered picture everywhere. */
  photo?: string;
  /** Made to a name, or a single letter, that the customer types. */
  personal?: "name" | "letter";
};

export const RING_SIZE: Choice = {
  label: "Ring size",
  values: ["4", "4.5", "5", "5.5", "6", "6.5", "7", "7.5", "8", "8.5", "9", "9.5", "10", "10.5", "11", "12", "13", "Not sure yet"],
  initial: "Not sure yet",
};
export const NECK: Choice = { label: "Chain length", values: ["16 in", "18 in", "20 in", "22 in", "24 in"], initial: "18 in" };
export const WRIST: Choice = { label: "Wrist length", values: ["6 in", "6.5 in", "7 in", "7.5 in", "8 in"], initial: "7 in" };

const solitaire = (cut: Cut, price: number, description: string, prongs: string): Product => ({
  slug: `${cut}-solitaire`,
  name: `${CUT_LABEL[cut]} solitaire`,
  kind: "rings",
  cut,
  price,
  diamondBand: 950,
  description,
  details: [`One ${CUT_LABEL[cut].toLowerCase()} diamond`, prongs, "Comfort-fit band that narrows toward the stone"],
  choice: RING_SIZE,
});

const pieces: Product[] = [
  solitaire("round", 2950, "The cut most people picture when they picture a diamond. Six prongs, a slim band and nothing in the way.", "Six prongs"),
  solitaire("oval", 2800, "Longer than it is wide, so it covers more of the finger than a round of the same weight.", "Four prongs"),
  solitaire("emerald", 2900, "Long, flat steps in place of small facets. It flashes slowly, in broad sheets of light.", "Four corner prongs"),
  solitaire("pear", 2700, "Round at one end, pointed at the other. Wear the point toward your fingertip.", "Five prongs, one guarding the point"),
  solitaire("cushion", 2750, "A square with its corners softened. The oldest-looking cut here, and a warm one.", "Four corner prongs"),
  solitaire("marquise", 2650, "Two points and a long curve between them. The longest stone for its weight.", "Six prongs, one at each point"),
  {
    slug: "diamond-band",
    name: "Diamond band",
    kind: "rings",
    price: 1850,
    description: "Round diamonds all the way around, held by small shared prongs. Worn alone or against a solitaire.",
    details: ["Round diamonds around the full band", "Shared prongs", "Made to size, since a full circle of stones is hard to resize"],
    choice: RING_SIZE,
  },
  {
    slug: "plain-band",
    name: "Plain band",
    kind: "rings",
    price: 620,
    description: "Solid gold, rounded inside and out so it slides on easily. There is room inside for an engraving.",
    details: ["Rounded inside for comfort", "High polish", "Can be engraved inside"],
    choice: RING_SIZE,
  },
  {
    slug: "name-pendant",
    name: "Name pendant",
    kind: "pendants",
    price: 1400,
    polished: 780,
    letters: { included: 5, each: 110 },
    description: "Your name, or someone else’s, cut in gold and filled with diamonds. Type it and watch it take shape.",
    details: ["Any name up to 12 letters", "Set with diamonds or left as polished gold", "Hangs from a rope chain"],
    choice: NECK,
    personal: "name",
  },
  {
    slug: "crown-initial",
    name: "Crown initial",
    kind: "pendants",
    price: 1250,
    description: "One bold letter under a small crown, both filled edge to edge with diamonds.",
    details: ["Any letter", "Diamonds across the full face", "Hangs from the crown"],
    choice: NECK,
    personal: "letter",
  },
  {
    slug: "gold-bar",
    name: "Framed gold bar",
    kind: "pendants",
    price: 1950,
    description: "A polished gold bar in a frame of round diamonds, on a heavy bail.",
    details: ["Polished bar at the center", "Frame set with round diamonds", "Diamond-set bail"],
    choice: NECK,
  },
  {
    slug: "diamond-cross",
    name: "Diamond cross",
    kind: "pendants",
    price: 980,
    description: "A straight-sided cross filled with diamonds from edge to edge.",
    details: ["Diamonds across the full face", "Polished edges", "Diamond-set bail"],
    choice: NECK,
  },
  {
    slug: "solitaire-pendant",
    name: "Solitaire pendant",
    kind: "pendants",
    cut: "round",
    price: 890,
    description: "One round diamond in four prongs on a fine chain. Easy to put on and forget about.",
    details: ["One round diamond", "Four prongs", "Fine cable chain"],
    choice: NECK,
  },
  {
    slug: "tennis-necklace",
    name: "Tennis necklace",
    kind: "chains",
    price: 6400,
    description: "A single line of round diamonds, each in its own four prongs, linked so the whole row drapes.",
    details: ["Round diamonds the whole way around", "Four prongs each", "Hidden clasp with a safety catch"],
    choice: NECK,
  },
  {
    slug: "rope-chain",
    name: "Rope chain",
    kind: "chains",
    price: 1150,
    description: "Small gold links twisted into a rope. Strong enough for a heavy pendant and bright enough without one.",
    details: ["Twisted links", "High polish", "Lobster clasp"],
    choice: NECK,
  },
  {
    slug: "tennis-bracelet",
    name: "Tennis bracelet",
    kind: "bracelets",
    price: 3600,
    description: "The same line of diamonds as the necklace, sized for the wrist.",
    details: ["Round diamonds the whole way around", "Four prongs each", "Hidden clasp with a safety catch"],
    choice: WRIST,
  },
  {
    slug: "gold-bangle",
    name: "Gold bangle",
    kind: "bracelets",
    price: 1300,
    description: "A solid oval of gold that keeps its shape. Stack two or three and you can hear them.",
    details: ["Oval, to follow the wrist", "High polish", "Slips on, no clasp"],
    choice: WRIST,
  },
  {
    slug: "diamond-studs",
    name: "Diamond studs",
    kind: "earrings",
    cut: "round",
    price: 1100,
    description: "A pair of round diamonds in four prongs each. They go with everything because they leave everything alone.",
    details: ["Two round diamonds", "Four prongs each", "Screw backs"],
  },
  {
    slug: "gold-hoops",
    name: "Gold hoops",
    kind: "earrings",
    price: 540,
    description: "Rounded hoops, a little thicker at the front so they catch the light where it counts.",
    details: ["Thicker at the front", "High polish", "Hinged post"],
  },
];

/** The order they sit in the case: mixed, so neighbours never look alike. */
const ORDER = [
  "name-pendant", "oval-solitaire", "tennis-necklace", "diamond-studs", "gold-bar", "round-solitaire", "tennis-bracelet",
  "crown-initial", "diamond-band", "rope-chain", "emerald-solitaire", "gold-hoops", "diamond-cross", "pear-solitaire",
  "gold-bangle", "solitaire-pendant", "cushion-solitaire", "plain-band", "marquise-solitaire",
];
const place = (p: Product) => (ORDER.includes(p.slug) ? ORDER.indexOf(p.slug) : ORDER.length);

export const catalog = [...pieces].sort((a, b) => place(a) - place(b));

export const findProduct = (slug: string) => catalog.find((p) => p.slug === slug);

/** The ways a piece can differ from the one in the case. */
export type Made = { band?: Band; text?: string; finish?: Finish };

/** What a piece costs made a particular way, in whole dollars. The bag and the checkout both use this. */
export function priceOf(product: Product, { band, text, finish }: Made = {}) {
  let price = finish === "polished" && product.polished ? product.polished : product.price;
  if (band === "diamond") price += product.diamondBand ?? 0;
  if (product.letters && text) price += Math.max(0, lettersIn(text) - product.letters.included) * product.letters.each;
  return price;
}

export const money = (dollars: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(dollars);

export type View = "front" | "side";

/** The picture for a piece: a real photo if there is one, otherwise the render. */
export const picture = (product: Product, metal: Metal, view: View = "front", band?: Band) =>
  product.photo ??
  asset(`/pieces/${product.slug}${band === "diamond" && product.diamondBand ? "-diamond" : ""}-${metal}-${view}.webp`);
