/** Ready-made shapes for pendants and earrings, drawn in a 100 by 100 box. */

export const MOTIFS = [
  "heart", "star", "moon", "sun", "cross", "crown", "cedar", "eye", "butterfly", "flower", "clover", "infinity", "paw", "bolt",
] as const;
export type Motif = (typeof MOTIFS)[number];

export const MOTIF_LABEL: Record<Motif, string> = {
  heart: "Heart",
  star: "Star",
  moon: "Moon",
  sun: "Sun",
  cross: "Cross",
  crown: "Crown",
  cedar: "Cedar",
  eye: "Evil eye",
  butterfly: "Butterfly",
  flower: "Flower",
  clover: "Clover",
  infinity: "Infinity",
  paw: "Paw",
  bolt: "Lightning",
};

type Outline = {
  d: string;
  /** Drawn as a line this wide instead of filled. */
  line?: number;
  /** A different shape for the gold behind, where the front has gaps that should not go right through. */
  back?: string;
  /** Holds the loose part in the middle when it's one piece of metal, with nothing behind it. */
  bars?: string;
};

const at = (radius: number, degrees: number, cx = 50, cy = 50) => {
  const a = ((degrees - 90) * Math.PI) / 180;
  return `${(cx + Math.cos(a) * radius).toFixed(1)} ${(cy + Math.sin(a) * radius).toFixed(1)}`;
};

/** Points around a circle at each of the given distances in turn. */
const burst = (points: number, radii: number[], cy = 50) =>
  `M${Array.from({ length: points }, (_, i) => at(radii[i % radii.length], (i / points) * 360, 50, cy)).join("L")}Z`;

/** The same path turned about the middle of the box. Takes absolute M, L and C only. */
const turned = (d: string, degrees: number) => {
  const a = (degrees * Math.PI) / 180;
  return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => {
    const dx = Number(x) - 50, dy = Number(y) - 50;
    return `${(50 + dx * Math.cos(a) - dy * Math.sin(a)).toFixed(1)} ${(50 + dx * Math.sin(a) + dy * Math.cos(a)).toFixed(1)}`;
  });
};
const around = (d: string, count: number, from = 0) =>
  Array.from({ length: count }, (_, i) => turned(d, from + (i / count) * 360)).join("");

const disc = (cx: number, cy: number, rx: number, ry = rx, lean = 0) => {
  const a = (lean * Math.PI) / 180;
  const dx = Math.cos(a) * rx, dy = Math.sin(a) * rx;
  const p = (s: number) => `${(cx + dx * s).toFixed(1)} ${(cy + dy * s).toFixed(1)}`;
  return `M${p(-1)}A${rx} ${ry} ${lean} 1 1 ${p(1)}A${rx} ${ry} ${lean} 1 1 ${p(-1)}Z`;
};

/** One layer of a cedar: a wide, flat spread of branches, pointed at both ends. */
const tier = (y: number, reach: number, rise: number) => {
  const x = (n: number) => (50 + reach * n).toFixed(1);
  const h = (n: number) => (y - rise * n).toFixed(1);
  return (
    `M${x(-1)} ${h(0)}C${x(-0.72)} ${h(0.12)} ${x(-0.5)} ${h(1)} ${x(0)} ${h(1)}C${x(0.5)} ${h(1)} ${x(0.72)} ${h(0.12)} ${x(1)} ${h(0)}` +
    `C${x(0.7)} ${h(-0.42)} ${x(0.36)} ${h(-0.3)} ${x(0)} ${h(-0.3)}C${x(-0.36)} ${h(-0.3)} ${x(-0.7)} ${h(-0.42)} ${x(-1)} ${h(0)}Z`
  );
};

const ALMOND = "M2 50C18 24 34 14 50 14C66 14 82 24 98 50C82 76 66 86 50 86C34 86 18 76 2 50Z";

const PETAL = "M50 52C41 44 34 33 34 21C34 10 41 4 50 4C59 4 66 10 66 21C66 33 59 44 50 52Z";
const LEAF = "M50 51C42 43 30 36 30 21C30 10 36 5 42 5C46 5 49 8 50 12C51 8 54 5 58 5C64 5 70 10 70 21C70 36 58 43 50 51Z";

export const MOTIF_OUTLINE: Record<Motif, Outline> = {
  heart: { d: "M50 92C20 68 4 50 4 31C4 16 16 6 29 6C39 6 46 11 50 20C54 11 61 6 71 6C84 6 96 16 96 31C96 50 80 68 50 92Z" },
  star: { d: burst(10, [50, 23], 53) },
  moon: { d: "M64 6A46 46 0 1 0 94 64A35.5 35.5 0 1 1 64 6Z" },
  sun: { d: burst(32, [50, 27, 38, 27]) },
  cross: { d: "M41 3L59 3L56.5 33L88 30.5L88 49.5L56.5 47L60 97L40 97L43.5 47L12 49.5L12 30.5L43.5 33Z" },
  crown: {
    d: `M14 88L5 32L30 54L50 17L70 54L95 32L86 88Z${disc(6.5, 27, 6.5)}${disc(50, 11, 7)}${disc(93.5, 27, 6.5)}`,
  },
  cedar: {
    d: `${tier(17, 15, 12)}${tier(31, 29, 13)}${tier(46, 39, 14)}${tier(61, 47, 14)}${tier(75, 40, 13)}M46 8L54 8L54.5 80C55.5 88 60 93 67 96L33 96C40 93 44.5 88 45.5 80Z`,
  },
  eye: {
    d: `${ALMOND}${disc(50, 50, 26)}${disc(50, 50, 14)}`,
    back: ALMOND,
    bars: "M22 47.2L78 47.2L78 52.8L22 52.8Z",
  },
  butterfly: {
    d: "M50 36C47 16 30 4 13 7C3 9 3 24 8 36C12 46 20 52 31 53C18 57 14 69 19 80C24 91 38 91 45 79C48 74 50 68 50 62C50 68 52 74 55 79C62 91 76 91 81 80C86 69 82 57 69 53C80 52 88 46 92 36C97 24 97 9 87 7C70 4 53 16 50 36Z",
  },
  flower: { d: around(PETAL, 5) },
  clover: { d: around(LEAF, 4, 45) },
  infinity: {
    d: "M50 50C58 36 66 28 77 28C87 28 93 38 93 50C93 62 87 72 77 72C66 72 58 64 50 50C42 36 34 28 23 28C13 28 7 38 7 50C7 62 13 72 23 72C34 72 42 64 50 50Z",
    line: 13,
  },
  paw: {
    d: `M50 47C63 47 81 65 80 80C79 93 64 92 50 88C36 92 21 93 20 80C19 65 37 47 50 47Z${disc(15, 47, 9.5, 13, -22)}${disc(36, 22, 10.5, 15.5, -8)}${disc(64, 22, 10.5, 15.5, 8)}${disc(85, 47, 9.5, 13, 22)}`,
  },
  bolt: { d: "M62 2L16 57L43 57L33 98L84 38L55 38Z" },
};
