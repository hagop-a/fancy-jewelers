import { CUT_LABEL, METAL_LABEL, NECK, RING_SIZE, WRIST, type Choice } from "../catalog";
import type { Cut } from "../jewel/cuts";
import { GEMSTONE_LABEL, isGemstone, type Gemstone } from "../jewel/gemstones";
import { isMetal, type Metal } from "../jewel/metals";
import { cleanName, SAMPLE_LETTER, SAMPLE_NAME, type Band, type Finish, type NameStyle } from "../jewel/names";
import { CUT_NAMES } from "../jewel/shapes";
import { unpackArt } from "./art";
import { MOTIF_LABEL, MOTIFS, type Motif } from "./motifs";

/** A piece someone has made up for themselves. Everything the preview shows is in here. */
export type Design = {
  piece: PieceKind;
  metal: Metal;
  /** What a pendant or an earring is made around. */
  shape: Shape;
  cut: Cut;
  stone: Gemstone;
  carat: Carat;
  band: Band;
  halo: boolean;
  finish: Finish;
  /** The name or letter on it. */
  text: string;
  lettering: NameStyle;
  /** A drawing, packed small by art.ts. */
  art: string;
  /** Ring size, or chain length. */
  size: string;
};

export const PIECES = ["ring", "band", "pendant", "earrings", "bracelet", "necklace"] as const;
export type PieceKind = (typeof PIECES)[number];
export const PIECE_LABEL: Record<PieceKind, string> = {
  ring: "Ring",
  band: "Band",
  pendant: "Pendant",
  earrings: "Earrings",
  bracelet: "Bracelet",
  necklace: "Necklace",
};

export const SHAPES = ["stone", "name", "letter", "hoop", "drawing", ...MOTIFS] as const;
export type Shape = (typeof SHAPES)[number];
export const isMotif = (shape: unknown): shape is Motif => MOTIFS.includes(shape as Motif);

export const CARATS = ["0.5", "1", "1.5", "2", "3"] as const;
export type Carat = (typeof CARATS)[number];
export const CARAT_LABEL: Record<Carat, string> = { "0.5": "½", "1": "1", "1.5": "1½", "2": "2", "3": "3" };

/** What people see first: a ring with some of everything on it. */
export const FIRST: Design = {
  piece: "ring",
  metal: "white",
  shape: "heart",
  cut: "oval",
  stone: "sapphire",
  carat: "1.5",
  band: "diamond",
  halo: true,
  finish: "diamonds",
  text: "",
  lettering: "script",
  art: "",
  size: "",
};

/** What a new idea starts from: nothing on it that nobody asked for. */
export const PLAIN: Design = { ...FIRST, metal: "yellow", cut: "round", stone: "diamond", carat: "1", band: "plain", halo: false };

/** The parts of a design that can be changed, given what it is. */
export type Part = "shape" | "text" | "lettering" | "cut" | "stone" | "carat" | "halo" | "band" | "finish";

export function partsOf(d: Pick<Design, "piece" | "shape" | "finish">): Part[] {
  const paved: Part[] = d.finish === "diamonds" ? ["finish", "stone"] : ["finish"];
  switch (d.piece) {
    case "ring":
      return ["cut", "stone", "carat", "halo", "band"];
    case "band":
    case "bracelet":
    case "necklace":
      return paved;
    case "pendant":
    case "earrings":
      if (d.shape === "stone") return ["shape", "cut", "stone", "carat", "halo"];
      if (d.shape === "hoop") return ["shape"];
      if (d.shape === "name") return ["shape", "text", "lettering", ...paved];
      if (d.shape === "letter") return ["shape", "text", ...paved];
      return ["shape", ...paved];
  }
}

/** Shapes that suit a piece. A name is too wide for an ear, and hoops only go there. */
export const suits = (piece: PieceKind, shape: Shape) =>
  piece === "pendant" ? shape !== "hoop" : piece === "earrings" ? shape !== "name" : true;

export const sizesFor = (piece: PieceKind): Choice | null =>
  piece === "ring" || piece === "band" ? RING_SIZE : piece === "bracelet" ? WRIST : piece === "earrings" ? null : NECK;

/** The design with anything that makes no difference to it set back to normal, so equal pieces compare equal. */
export function essence(d: Design): Design {
  const parts = partsOf(d);
  const keep = <K extends keyof Design>(key: K, part: Part) => (parts.includes(part) ? d[key] : FIRST[key]);
  return {
    piece: d.piece,
    metal: d.metal,
    shape: keep("shape", "shape"),
    cut: keep("cut", "cut"),
    stone: keep("stone", "stone"),
    carat: keep("carat", "carat"),
    band: keep("band", "band"),
    halo: keep("halo", "halo"),
    finish: keep("finish", "finish"),
    text: keep("text", "text").trim(),
    lettering: keep("lettering", "lettering"),
    art: parts.includes("shape") && d.shape === "drawing" ? d.art : "",
    size: d.size,
  };
}

const oneOf = <T extends string>(list: readonly T[], value: unknown, otherwise: T): T =>
  list.includes(value as T) ? (value as T) : otherwise;

/** Checks a design that came from a link, a saved draft or a language model. Bad parts fall back to `base`. */
export function checkDesign(raw: Record<string, unknown>, base: Design = FIRST): Design {
  const piece = oneOf(PIECES, raw.piece, base.piece);
  const wanted = oneOf(SHAPES, raw.shape, base.shape);
  const art = typeof raw.art === "string" && unpackArt(raw.art) ? raw.art : base.art;
  let shape = wanted === "drawing" && !art ? "heart" : wanted;
  if (!suits(piece, shape)) shape = piece === "earrings" ? "stone" : "heart";
  const sizes = sizesFor(piece)?.values ?? [];
  const size = raw.size ?? base.size;
  return {
    piece,
    shape,
    art,
    metal: isMetal(raw.metal) ? raw.metal : base.metal,
    cut: oneOf(CUT_NAMES, raw.cut, base.cut),
    stone: isGemstone(raw.stone) ? raw.stone : base.stone,
    carat: oneOf(CARATS, String(raw.carat), base.carat),
    band: oneOf(["plain", "diamond"] as const, raw.band, base.band),
    halo: raw.halo === undefined ? base.halo : raw.halo === true || raw.halo === "yes",
    finish: oneOf(["diamonds", "polished"] as const, raw.finish, base.finish),
    text: typeof raw.text === "string" ? cleanName(raw.text) : base.text,
    lettering: oneOf(["script", "block"] as const, raw.lettering, base.lettering),
    size: sizes.includes(String(size)) ? String(size) : "",
  };
}

/** A design as part of a web address. Opening it brings the same piece back. */
export function designQuery(design: Design): string {
  const d = essence(design);
  const query = new URLSearchParams({ piece: d.piece, metal: d.metal });
  for (const part of partsOf(d)) query.set(part, part === "halo" ? (d.halo ? "yes" : "no") : String(d[part]));
  if (d.text === "") query.delete("text");
  if (d.art) query.set("art", d.art);
  if (d.size) query.set("size", d.size);
  return query.toString();
}

export const designFromQuery = (query: URLSearchParams): Design => checkDesign(Object.fromEntries(query));

const PLURAL: Partial<Record<Gemstone, string>> = { ruby: "rubies", citrine: "citrines" };
export const stonesLabel = (stone: Gemstone) => PLURAL[stone] ?? `${GEMSTONE_LABEL[stone].toLowerCase()}s`;

/** A design in a sentence, for Sam and for anyone who can't see the picture. */
export function describeDesign(design: Design): string {
  const d = essence(design);
  const metal = METAL_LABEL[d.metal].toLowerCase();
  const stone = GEMSTONE_LABEL[d.stone].toLowerCase();
  const paved = d.finish === "diamonds" ? `set with ${stonesLabel(d.stone)}` : "polished, with no stones";
  const single = `${CUT_LABEL[d.cut]}${d.cut === "emerald" ? "-cut" : ""} ${stone}`;
  const weight = `about ${CARAT_LABEL[d.carat]} ${d.carat === "0.5" || d.carat === "1" ? "carat" : "carats"}`;
  const sizes = sizesFor(d.piece);
  const size = d.size && sizes ? `, ${sizes.label.toLowerCase()} ${d.size.toLowerCase()}` : "";

  const words = (): string => {
    switch (d.piece) {
      case "ring": {
        const extras = [d.halo && "a halo", d.band === "diamond" && "small diamonds on the band"].filter(Boolean).join(" and ");
        return `${single} ring in ${metal}, ${weight}${extras ? `, with ${extras}` : ""}`;
      }
      case "band":
        return d.finish === "diamonds" ? `Band in ${metal}, ${stonesLabel(d.stone)} all the way around` : `Plain band in ${metal}`;
      case "bracelet":
        return d.finish === "diamonds" ? `Tennis bracelet in ${metal}, ${paved}` : `Plain bangle in ${metal}`;
      case "necklace":
        return d.finish === "diamonds" ? `Tennis necklace in ${metal}, ${paved}` : `Rope chain in ${metal}`;
      default: {
        const kind = d.piece === "earrings" ? "earrings" : "pendant";
        if (d.shape === "stone") {
          return `${single} ${d.piece === "earrings" ? "studs" : kind} in ${metal}, ${weight}${d.piece === "earrings" ? " each" : ""}${d.halo ? ", with a halo" : ""}`;
        }
        if (d.shape === "hoop") return `Hoops in ${metal}`;
        if (d.shape === "name") return `Name pendant in ${metal}, “${d.text || SAMPLE_NAME}” in ${d.lettering} letters, ${paved}`;
        if (d.shape === "letter") {
          const letter = (Array.from(d.text)[0] ?? SAMPLE_LETTER).toLocaleUpperCase();
          return `Letter ${letter} ${kind}${d.piece === "pendant" ? " under a crown" : ""} in ${metal}, ${paved}`;
        }
        if (d.shape === "drawing") return `${d.piece === "earrings" ? "Earrings" : "Pendant"} from a drawing, in ${metal}, ${paved}`;
        return `${MOTIF_LABEL[d.shape]} ${kind} in ${metal}, ${paved}`;
      }
    }
  };
  return words() + size;
}

/** The catalog page for a design that is already in the case, if it is. */
export function inTheCase(design: Design): string | null {
  const d = essence(design);
  const plain = d.stone === "diamond";
  const metal: Record<string, string> = d.metal === "yellow" ? {} : { metal: d.metal };
  const to = (slug: string, more: Record<string, string> = {}) => {
    const query = new URLSearchParams({ ...metal, ...more }).toString();
    return `/shop/${slug}${query ? `?${query}` : ""}`;
  };
  switch (d.piece) {
    case "ring":
      return plain && !d.halo && d.carat === "1.5" ? to(`${d.cut}-solitaire`, d.band === "diamond" ? { band: "diamond" } : {}) : null;
    case "band":
      return d.finish === "polished" ? to("plain-band") : plain ? to("diamond-band") : null;
    case "bracelet":
      return d.finish === "polished" ? to("gold-bangle") : plain ? to("tennis-bracelet") : null;
    case "necklace":
      return d.finish === "polished" ? to("rope-chain") : plain ? to("tennis-necklace") : null;
    case "earrings":
      if (d.shape === "hoop") return to("gold-hoops");
      return d.shape === "stone" && d.cut === "round" && plain && !d.halo && d.carat === "1.5" ? to("diamond-studs") : null;
    case "pendant":
      if (d.shape === "name" && plain && d.text) return to("name-pendant", { name: d.text, lettering: d.lettering, finish: d.finish });
      if (d.shape === "letter" && plain && d.finish === "diamonds" && d.text) return to("crown-initial", { name: d.text });
      if (d.shape === "cross" && plain && d.finish === "diamonds") return to("diamond-cross");
      return d.shape === "stone" && d.cut === "round" && plain && !d.halo && d.carat === "1.5" ? to("solitaire-pendant") : null;
  }
}
