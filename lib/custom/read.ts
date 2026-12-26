import { CUT_LABEL, METAL_LABEL, RING_SIZE } from "../catalog";
import type { Cut } from "../jewel/cuts";
import { GEMSTONE_LABEL, type Gemstone } from "../jewel/gemstones";
import { cleanName } from "../jewel/names";
import { CARAT_LABEL, CARATS, checkDesign, PIECE_LABEL, PLAIN, sizesFor, stonesLabel, suits, type Carat, type Design } from "./design";
import { MOTIF_LABEL, type Motif } from "./motifs";

/** What was made of someone's description. */
export type Reading = {
  design: Design;
  /** What it understood and changed, a few words each. */
  heard: string[];
  /** What it noticed but the preview can't show. Sam still gets it. */
  noted: string[];
  /** Something they asked to have drawn that isn't in the set of shapes. */
  unknown?: string;
  /** Budget in dollars, if they gave one. */
  budget?: number;
};

/**
 * The free, built-in reader: it picks jewelry words out of a sentence. It needs no
 * account, costs nothing and answers at once. A language model can take over by
 * returning the same thing; see lib/server/readers.ts.
 */
export function readIdea(words: string, current: Design): Reading {
  const text = new Sentence(words);
  // "Make it rose gold" changes what is there. "A moon pendant" is a new idea, and starts clean.
  const now: Design = isChange(words) ? current : { ...PLAIN, piece: current.piece, art: current.art };
  const heard: string[] = [];
  const noted: string[] = [];
  const next: Partial<Design> = {};
  let unknown: string | undefined;
  let budget: number | undefined;

  // Things for Sam alone come out first, so their words are not taken for anything else.
  const engraved = text.take(/[“"]([^”"]{1,40})[”"]\s+engraved\b(?:\s+(?:on|inside|in)\s+(?:the\s+)?(?:inside|back|band|it))?/iu) ?? text.take(/\bengrav(?:ed|ing|e)?\b(?:\s+(?:on|inside|in)\s+(?:the\s+)?(?:inside|back|band|it))?\s*(?:with|that says|saying|reading|of|:)?\s*(?:the (?:words?|date|name)\s*)?(?:[“"]([^”"]{1,40})[”"]|(\d[\d/.\-\s]{3,12}\d|\p{Lu}[\p{L}'’&+ ]{0,30}))?/iu);
  if (engraved) {
    const what = (engraved[1] ?? engraved[2])?.trim();
    noted.push(what ? `engraving: “${what}”` : "engraving");
  }
  const money =
    text.take(/(?:under|below|budget(?:\s+(?:of|is|around|about))*|max(?:imum)?|up to|less than|no more than|around|about|spend)\s*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|grand|thousand)?\s*(?:dollars|bucks|usd)?(?!\s*(?:ct|carat|k\b|in\b|inch))/i, (m) => /\$|k|grand|thousand|dollar|buck|usd/i.test(m[0]) || Number(m[1].replace(/,/g, "")) >= 100) ??
    text.take(/\$\s*(\d[\d,]*(?:\.\d+)?)\s*(k|grand|thousand)?/i);
  if (money) {
    budget = Math.round(Number(money[1].replace(/,/g, "")) * (money[2] ? 1000 : 1));
    noted.push(`budget: $${budget.toLocaleString("en-US")}`);
  }
  const karat = text.take(/\b(9|10|14|18|21|22|24)\s*-?\s*(?:k|kt|karats?|carat gold)\b/i);
  if (karat) noted.push(`${karat[1]}k gold`);

  // Names and letters. Quotation marks settle it; otherwise look for "says", "name" and the like.
  const named =
    text.take(/[“"]([^”"]{1,24})[”"]/u) ??
    text.take(/(?:^|\s)[‘']([^’']{1,14})[’'](?=\s|$|[.,!])/u) ??
    text.take(/\b(?:says?|saying|reads|reading|spells?|spelling|spelled|written)\s+(?:out\s+)?([\p{L}\p{M}][\p{L}\p{M}'’-]{0,11})/iu, (m) => !COMMON.has(m[1].toLowerCase())) ??
    text.take(/\b(?:[Nn]amed?|NAME)\b[,:]?\s+(?:is\s+|of\s+)?(\p{Lu}[\p{L}\p{M}'’-]{1,11})/u, (m) => !COMMON.has(m[1].toLowerCase())) ??
    text.take(/(?<![.!?]\s)(?<!^)\b(\p{Lu}[\p{L}\p{M}'’-]{1,11})(?=\s+(?:name|necklace|pendant|nameplate)\b)/u, (m) => !COMMON.has(m[1].toLowerCase()));
  const letter =
    text.take(/\b(?:initials?|letter|monogram)[,:]?\s+(?:is\s+|of\s+)?[“"']?(\p{L})[”"']?(?![\p{L}'’])/iu, (m) => !/^a$/.test(m[1])) ??
    text.take(/(?:^|\s)(\p{Lu})\s+(?:initial|letter|pendant|necklace|charm|earrings)\b/u);
  if (letter || (named && Array.from(named[1].trim()).length === 1)) {
    next.shape = "letter";
    next.text = cleanName(letter?.[1] ?? named![1]).toLocaleUpperCase();
    heard.push(`the letter ${next.text}`);
  } else if (named) {
    next.shape = "name";
    next.text = cleanName(named[1]).trim();
    heard.push(`“${next.text}”`);
  } else if (text.has(/\binitials?\b|\bmonogram\b/i)) {
    next.shape = "letter";
    heard.push("an initial");
  } else if (text.has(/\bname\s?plate\b|\bnames?\b/i)) {
    next.shape = "name";
    heard.push("a name");
  }
  if (text.take(/\b(?:script|cursive|hand\s?writ\w+|calligraphy)\b/i)) {
    next.lettering = "script";
    heard.push("script letters");
  } else if (text.take(/\b(?:block|bold|capitals?|all caps)\b(?:\s+letters?)?/i)) {
    next.lettering = "block";
    heard.push("block letters");
  }

  // Metal.
  const alloy = text.take(/\b(rose|pink|red|white|yellow)[\s-]*gold\b/i) ?? text.take(/(?:^\s*|\b(?:in|to|it|be|make it)\s+)(rose|white|yellow)\b(?!\s+(?:diamond|stone|sapphire))/i);
  if (alloy) {
    const tone = alloy[1].toLowerCase();
    next.metal = tone === "white" ? "white" : tone === "yellow" ? "yellow" : "rose";
    heard.push(METAL_LABEL[next.metal].toLowerCase());
  } else {
    const other = text.take(/\b(platinum|palladium|sterling silver|silver)\b/i);
    if (other) {
      next.metal = "white";
      noted.push(`${other[1].toLowerCase()} (shown as white gold)`);
    } else if (text.take(/\b(?:solid\s+|real\s+)?gold\b/i) && now.metal !== "yellow") {
      next.metal = "yellow";
      heard.push("yellow gold");
    }
  }

  // Weight of the stone.
  const weight = text.take(/(\d+(?:\.\d+)?|\d\s*[½]|½|\b(?:half(?: an?)?|one(?: and a half)?|two|three|four|five|an?))\s*-?\s*(?:ct|cts|carats?)\b/i);
  if (weight) {
    const carats = amount(weight[1]);
    const nearest = CARATS.reduce((a, b) => (Math.abs(Number(b) - carats) < Math.abs(Number(a) - carats) ? b : a));
    next.carat = nearest;
    if (Math.abs(Number(nearest) - carats) > 0.05) noted.push(`${carats} carats (shown as ${CARAT_LABEL[nearest]})`);
    else heard.push(`${CARAT_LABEL[nearest]} ${Number(nearest) > 1 ? "carats" : "carat"}`);
  } else {
    const step = (by: number): Carat => CARATS[Math.min(CARATS.length - 1, Math.max(0, CARATS.indexOf(now.carat) + by))];
    if (text.take(/\b(?:bigger|larger|make (?:it|the (?:stone|diamond)) big)\b/i)) {
      next.carat = step(1);
      heard.push("a bigger stone");
    } else if (text.take(/\bsmaller\b(?:\s+(?:stone|diamond|one))?/i)) {
      next.carat = step(-1);
      heard.push("a smaller stone");
    } else if (text.take(/\b(?:huge|massive|giant|statement)\b/i)) {
      next.carat = "3";
      heard.push("a big stone");
    } else if (text.take(/\b(?:dainty|petite|delicate|tiny (?:diamond|stone))\b/i)) {
      next.carat = "0.5";
      heard.push("kept small");
    }
  }

  // Band and halo. The versions that take something away are looked for first.
  const noBand = text.take(/\b(?:no|without|remove(?:\s+the)?|lose(?:\s+the)?|take off(?:\s+the)?|skip(?:\s+the)?)\s+(?:(?:small|little|tiny|any|side)\s+)*(?:diamonds?|stones?|pav[eé])\s+(?:on|in|around|along|from)\s+(?:the\s+)?(?:band|sides?|shank)|\b(?:plain|simple|smooth|thin)\s+(?:gold\s+)?band\b|\bband\s+(?:to\s+be\s+|be\s+|is\s+)?(?:plain|simple|smooth)\b/i);
  const pavedBand = !noBand && text.take(/\b(?:(?:small|little|tiny|side)\s+)*(?:diamonds?|stones?)\s+(?:on|in|along|down|around|all\s+(?:over|along|around|down))\s+(?:the\s+)?(?:band|sides?|shank)\b|\bdiamond\s+(?:band|shank|sides)\b|\bpav[eé]\s+(?:band|sides?)\b|\bside\s+(?:stones|diamonds)\b/i);
  const hidden = text.take(/\bhidden\s+halo\b/i);
  if (hidden) heard.push("a hidden halo");
  const halo = text.take(/\b(no|without(?:\s+(?:a|the))?|remove\s+the|lose\s+the)\s+halo\b|\bhalo\b/i);
  if (halo) {
    next.halo = !halo[1];
    heard.push(next.halo ? "a halo" : "no halo");
  }

  // Cuts, before stones, since "emerald cut" and "emerald" are different things.
  const cut =
    text.take(/\b(emerald|heart|round|oval|cushion|pear|marquise|princess|square|radiant|asscher|baguette|trillion)[\s-]*(?:cut|shaped?(?=\s+(?:diamond|stone|cut|sapphire|ruby|emerald|ring|solitaire|center)))\b/i) ??
    text.take(/\b(round|oval|cushion|pear|tear\s?drop|marquise|princess|radiant|asscher|baguette|brilliant)\b/i);
  if (cut) {
    const [shown, exact] = CUT_WORDS[cut[1].toLowerCase().replace(/\s/g, "")] ?? ["round", true];
    next.cut = shown;
    if (exact) heard.push(`${CUT_LABEL[shown].toLowerCase()} cut`);
    else noted.push(`${cut[1].toLowerCase()} cut (shown as ${CUT_LABEL[shown].toLowerCase()})`);
  }

  // Stones. "No diamonds" has to be caught before "diamonds" is.
  const bare = text.take(/\b(?:no|without(?:\s+any)?|remove(?:\s+the)?|lose the)\s+(?:diamonds?|stones?|gems?)\b|\b(?:just|only|all|plain|solid|polished)\s+(?:polished\s+)?(?:gold|metal)\b|\bpolished\b|\bhigh polish\b/i);
  const month = text.take(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b(?=.*\b(?:birth|born|stone)|\s*(?:baby|birthday))|(?<=\b(?:birth\w*|born)\b.*)\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i);
  if (month) {
    const name = (month[1] ?? month[2]).toLowerCase();
    text.take(/\bbirth\s?stones?\b/i);
    const gem = BIRTHSTONE[name];
    const Name = name[0].toUpperCase() + name.slice(1);
    if (gem) {
      next.stone = gem;
      heard.push(`${GEMSTONE_LABEL[gem].toLowerCase()} for ${Name}`);
    } else noted.push(`${Name}’s stones are pearl and alexandrite, which the preview can’t show yet`);
  }
  const jewel = !next.stone && text.take(/\b(sapphires?|rub(?:y|ies)|emeralds?|amethysts?|aquamarines?|garnets?|peridots?|tourmalines?|citrines?|topaz|(?:blue|green|red|purple|pink|yellow|orange)\s+(?:stones?|gems?|diamonds?))\b/i);
  if (jewel) {
    const word = jewel[1].toLowerCase();
    const [, gem] = STONE_WORDS.find(([pattern]) => pattern.test(word))!;
    next.stone = gem;
    heard.push(/diamond/.test(word) ? word : GEMSTONE_LABEL[gem].toLowerCase());
    if (/pink/.test(words) && gem === "sapphire") {
      next.stone = "tourmaline";
      heard.splice(-1, 1);
      noted.push("pink sapphire (shown as pink tourmaline)");
    }
  }
  if (!next.stone && !cut?.[0].match(/emerald/i)) {
    const colour = text.take(/\b(blue|green|red|purple|pink)\b/i);
    if (colour) {
      next.stone = STONE_WORDS.find(([pattern]) => pattern.test(colour[1].toLowerCase()))![1];
      heard.push(GEMSTONE_LABEL[next.stone].toLowerCase());
    }
  }
  const grown = text.take(/\b(moissanites?|lab[\s-]*(?:grown|made|created)?(?:\s+diamonds?)?|cubic zirconia|cz)\b/i);
  if (grown) {
    next.stone = "diamond";
    noted.push(grown[1].toLowerCase());
  }
  const unshown = text.take(/\b(opals?|pearls?|turquoise|onyx|tanzanites?|alexandrites?|jade|morganites?|black diamonds?|moonstones?)\b/i);
  if (unshown) noted.push(`${unshown[1].toLowerCase()}, which the preview can’t show yet`);
  const iced = !bare && text.take(/\b(?:iced(?:\s+out)?|covered (?:in|with)|full of|filled with|set with|all|with|bust\s*down)\s+(?:(?:small|little|tiny|real)\s+)*diamonds?\b|\bic(?:ed|y)(?:\s+out)?\b|\bpav[eé]\b|\bbling\b|\bsparkl\w+/i);
  const diamond = !next.stone && text.take(/\bdiamonds?\b/i);
  if (diamond || (iced && !next.stone && /diamond/i.test(iced[0]))) {
    if (now.stone !== "diamond") next.stone = "diamond";
  }

  // The shape of a pendant or earrings.
  const motif = MOTIF_WORDS.find(([pattern]) => text.take(pattern));
  if (motif && !next.shape) {
    next.shape = motif[1];
    heard.push(MOTIF_LABEL[motif[1]].toLowerCase());
  }

  // What it is.
  const kind = PIECE_WORDS.find(([pattern]) => text.take(pattern))?.[1];
  const wasShape = now.piece === "pendant" || now.piece === "earrings";
  let piece = now.piece;
  if (kind === "ring" || kind === "earrings" || kind === "bracelet") piece = kind;
  else if (kind === "hoop") {
    piece = "earrings";
    next.shape = "hoop";
  } else if (kind === "band") piece = next.cut || next.halo || weight ? "ring" : "band";
  else if (kind === "chain" && next.shape) piece = "pendant";
  else if (kind === "chain") {
    piece = "necklace";
    next.finish = "polished";
  } else if (kind === "tennis") {
    piece = text.has(/necklace/i) || /necklace/i.test(words) ? "necklace" : "bracelet";
    next.finish = "diamonds";
  } else if (kind === "pendant" || kind === "necklace") {
    piece = "pendant";
    if (!next.shape && !wasShape) next.shape = next.stone || next.cut || weight ? "stone" : now.shape;
  } else if (next.shape && !wasShape) piece = "pendant";
  else if ((next.cut || halo || weight) && !wasShape) piece = "ring";
  else if ((pavedBand || noBand) && piece !== "ring") piece = /\bband\b/i.test(words) && !next.cut ? "band" : "ring";
  if (kind || piece !== now.piece) {
    next.piece = piece;
    const label = kind === "tennis" ? `a tennis ${piece}` : kind === "hoop" ? "hoops" : kind === "chain" && piece === "necklace" ? "a chain" : PIECE_LABEL[piece].toLowerCase();
    heard.unshift(label);
  }

  // Where the stones go depends on what it turned out to be.
  if (piece === "ring") {
    if (noBand || (bare && !pavedBand)) {
      next.band = "plain";
      heard.push("a plain band");
    } else if (pavedBand || iced || hidden) {
      next.band = "diamond";
      if (!hidden) heard.push("diamonds on the band");
    }
    if (diamond && !next.stone) heard.push("diamond");
  } else if (piece === "band") {
    if (bare || noBand) {
      next.finish = "polished";
      heard.push("polished");
    } else if (pavedBand || iced || diamond || next.stone) {
      next.finish = "diamonds";
      heard.push(`set with ${stonesLabel(next.stone ?? "diamond")}`);
    } else if (kind === "band") next.finish = "polished";
  } else if (bare) {
    next.finish = "polished";
    heard.push("no stones");
    if (piece !== "bracelet" && piece !== "necklace" && (next.shape ?? now.shape) === "stone") next.shape = "heart";
  } else if (iced || diamond || next.stone) {
    next.finish = "diamonds";
    if (iced || diamond) heard.push("diamonds");
  }
  if (piece === "bracelet" && kind === "bracelet" && /bangle|cuff/i.test(words) && !iced) next.finish = "polished";
  if (piece === "earrings") {
    if (/\bstuds?\b/i.test(words) && !next.shape) next.shape = "stone";
    if (next.cut && !motif && next.shape !== "hoop") next.shape = "stone";
    if (!suits("earrings", next.shape ?? now.shape)) next.shape = "stone";
    if (now.piece !== "earrings" && !next.shape) next.shape = "stone";
  }
  if (piece === "pendant" && !motif && !named && !letter && next.shape === undefined && (next.cut || weight)) next.shape = "stone";
  if (piece === "ring" && text.has(/\b(?:signet|three[\s-]*stone|bezel|channel|tension|vintage|antique|twist(?:ed)?|split shank|two[\s-]*tone)\b/i)) {
    noted.push(text.take(/\b(signet|three[\s-]*stone|bezel|channel|tension|vintage|antique|twist(?:ed)?|split shank|two[\s-]*tone)\b/i)![1].toLowerCase());
  }

  // Size, against what this piece comes in.
  const sizes = sizesFor(piece)?.values ?? [];
  const wear = text.take(/\bsize\s*(\d{1,2}(?:\.\d|\s*½|\s+1\/2)?)/i) ?? text.take(/\b(\d{1,2}(?:\.\d)?)\s*-?\s*(?:inch(?:es)?|in\b|″|")/i);
  if (wear && sizes.length) {
    const asked = amount(wear[1]);
    const value = sizes.find((s) => parseFloat(s) === asked);
    if (value) {
      next.size = value;
      heard.push(sizesFor(piece) === RING_SIZE ? `size ${value}` : value);
    } else noted.push(`size ${asked}`);
  }

  // A thing they want drawn that isn't one of the shapes: the word left over next to "pendant" or after "like a".
  if (!motif && !named && !letter) {
    for (const [, before, after] of words.matchAll(UNKNOWN_THING)) {
      const thing = (before ?? after).toLowerCase();
      if (COMMON.has(thing) || !text.has(new RegExp(`(?<![\\p{L}])${thing}(?![\\p{L}])`, "iu"))) continue;
      unknown = thing;
      break;
    }
  }

  const design = checkDesign({ ...now, ...next }, now);
  return { design, heard: [...new Set(heard)], noted, unknown, budget };
}

const UNKNOWN_THING =
  /([\p{L}-]{3,})\s+(?:pendant|necklace|charm|earrings|medallion|logo)\b|\b(?:like|shape of|picture of|drawing of)\s+(?:an?\s+|the\s+|my\s+)?([\p{L}-]{3,})/giu;

const isChange = (words: string) =>
  /^\s*(?:(?:now|ok|okay|please|can you|could you|actually|then|just|let['’]s)[\s,]+)*(?:(?:make|give|turn|get)\s+(?:it|them|the|that|this)\b|(?:change|add|remove|take|switch|swap|use|put|try|lose|keep|no|without|with|bigger|larger|smaller|but|and|more|less|in|same|it|the)\b)/i.test(words) ||
  /^\s*[\p{L}-]+(?:\s+(?:gold|cut|band|halo|stone|letters))?\s*$/iu.test(words);

/** Words are crossed out as they are understood, so nothing is counted twice. */
class Sentence {
  private left: string;
  constructor(words: string) {
    this.left = words;
  }
  has(pattern: RegExp) {
    return pattern.test(this.left);
  }
  take(pattern: RegExp, only: (m: RegExpMatchArray) => boolean = () => true): RegExpMatchArray | null {
    const all = [...this.left.matchAll(new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`))];
    const found = all.find((m) => only(m));
    if (!found) return null;
    this.left = `${this.left.slice(0, found.index)} ${this.left.slice(found.index + found[0].length)}`;
    return found;
  }
}

const NUMBER: Record<string, number> = { half: 0.5, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
function amount(word: string) {
  const w = word.toLowerCase().trim();
  if (/^half/.test(w)) return 0.5;
  if (/and a half/.test(w)) return (NUMBER[w.split(" ")[0]] ?? 1) + 0.5;
  if (NUMBER[w]) return NUMBER[w];
  return (parseFloat(w) || 0) + (/½|1\/2/.test(w) ? 0.5 : 0);
}

/** Each word for a cut, the one that is shown for it, and whether that is what was asked for. */
const CUT_WORDS: Record<string, [Cut, boolean]> = {
  round: ["round", true], brilliant: ["round", true], oval: ["oval", true], cushion: ["cushion", true], pear: ["pear", true],
  teardrop: ["pear", true], marquise: ["marquise", true], emerald: ["emerald", true], princess: ["cushion", false],
  square: ["cushion", false], radiant: ["emerald", false], asscher: ["emerald", false], baguette: ["emerald", false],
  trillion: ["pear", false], heart: ["round", false],
};

const STONE_WORDS: [RegExp, Gemstone][] = [
  [/sapphire|blue/, "sapphire"], [/rub|red/, "ruby"], [/emerald|green/, "emerald"], [/amethyst|purple/, "amethyst"],
  [/aquamarine|topaz/, "aquamarine"], [/garnet/, "garnet"], [/peridot/, "peridot"], [/tourmaline|pink/, "tourmaline"],
  [/citrine|yellow|orange/, "citrine"],
];

const BIRTHSTONE: Record<string, Gemstone | undefined> = {
  january: "garnet", february: "amethyst", march: "aquamarine", april: "diamond", may: "emerald", july: "ruby",
  august: "peridot", september: "sapphire", october: "tourmaline", november: "citrine", december: "aquamarine",
};

const MOTIF_WORDS: [RegExp, Motif][] = [
  [/\bhearts?\b(?:[\s-]*shaped?)?/i, "heart"],
  [/\bbutterfl(?:y|ies)\b/i, "butterfly"],
  [/\b(?:evil[\s-]*eye|nazar|eye)\b/i, "eye"],
  [/\b(?:crescent(?:\s+moon)?|moon|lunar)\b/i, "moon"],
  [/\bstars?\b/i, "star"],
  [/\b(?:sun|sunshine|sunburst)\b/i, "sun"],
  [/\b(?:cross|crucifix)(?:es)?\b/i, "cross"],
  [/\b(?:cedars?(?:\s+tree)?|lebanon|lebanese)\b/i, "cedar"],
  [/\b(?:crowns?|tiara|king|queen)\b/i, "crown"],
  [/\b(?:clover|shamrock|four[\s-]*leaf)\b/i, "clover"],
  [/\b(?:flowers?|daisy|blossom|lily|floral)\b/i, "flower"],
  [/\b(?:infinity|forever)\b/i, "infinity"],
  [/\b(?:paws?(?:\s+print)?|dogs?|puppy|cats?|kitten)\b/i, "paw"],
  [/\b(?:lightning(?:\s+bolt)?|bolt|thunder)\b/i, "bolt"],
];

const PIECE_WORDS: [RegExp, "ring" | "band" | "pendant" | "necklace" | "earrings" | "hoop" | "bracelet" | "chain" | "tennis"][] = [
  [/\btennis\b(?:\s+(?:bracelet|necklace|chain))?/i, "tennis"],
  [/\bhoops?\b(?:\s+earrings?)?/i, "hoop"],
  [/\b(?:ear\s?rings?|studs?)\b/i, "earrings"],
  [/\b(?:bracelets?|bangles?|cuff|anklet)\b/i, "bracelet"],
  [/\b(?:pendants?|medallion|charm|name\s?plate|locket)\b/i, "pendant"],
  [/\b(?:wedding|eternity|anniversary|men'?s)\s+(?:band|ring)\b/i, "band"],
  [/\b(?:engagement|promise|proposal|solitaire|cocktail)(?:\s+ring)?\b|\brings?\b/i, "ring"],
  [/(?<!\bthe\s+)\bbands?\b/i, "band"],
  [/\b(?:rope|cuban|cable|figaro|gold)\s+(?:chain|link)\b/i, "chain"],
  [/\bnecklaces?\b/i, "necklace"],
  [/\bchains?\b/i, "chain"],
];

/** Words that turn up where a name would, and aren't one. */
const COMMON = new Set(
  ("a an and or the for my your his her our their this that it is in on of to with without from like just some something " +
    "pendant pendants necklace ring rings band earring earrings bracelet chain charm medallion piece jewelry custom " +
    "gold white yellow rose pink silver platinum diamond diamonds stone stones small little tiny big large nice simple plain " +
    "name names plate letter letters initial script block cursive bold polished iced round oval pear cushion marquise emerald " +
    "daughter son mom mother wife husband girlfriend boyfriend sister brother friend baby grandma i we me want need make please " +
    "wedding engagement birthday gift hanging matching beautiful pretty cute elegant classic modern dainty delicate new").split(" "),
);
