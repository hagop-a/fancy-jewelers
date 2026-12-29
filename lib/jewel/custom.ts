import * as THREE from "three";
import { PAD, paintArt, unpackArt } from "../custom/art";
import type { Design } from "../custom/design";
import { MOTIF_OUTLINE, type Motif } from "../custom/motifs";
import type { Point2 } from "./cuts";
import { wire } from "./grid";
import { Palette, relief, rope } from "./parts";
import { bail, buildPiece, finish, hang, namePendant, topOf, v, type Piece, type PieceOptions } from "./pieces";
import { grow, joined, paint, union, type Shape } from "./relief";
import { USUAL_CARAT } from "./ring";

type Artist = (c: CanvasRenderingContext2D) => void;
type Box = { left: number; top: number; width: number; height: number };

/** Longest side of the working drawing, in pixels, and the clear edge kept around it. */
const FIELD = 560;
const EDGE = 48;

/** The part of a drawing that has something in it. */
function extent(shape: Shape): Box | null {
  let left = shape.width, right = -1, top = shape.height, bottom = -1;
  for (let y = 0; y < shape.height; y++) {
    for (let x = 0; x < shape.width; x++) {
      if (shape.data[y * shape.width + x] < 0) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return right < left ? null : { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/** What the piece is made around, the size of the square it is drawn in, and the gold behind it if that differs. */
type Work = { draw: Artist; box: number; back?: Artist };

function motifWork(motif: Motif): Work {
  const { d, line, back } = MOTIF_OUTLINE[motif];
  return {
    box: 100,
    draw: (c) => {
      const path = new Path2D(d);
      if (line) {
        c.lineWidth = line;
        c.stroke(path);
      } else c.fill(path, back ? "evenodd" : "nonzero");
    },
    back: back ? (c) => c.fill(new Path2D(back)) : undefined,
  };
}

function artist(design: Design, o: PieceOptions): Work {
  if (design.shape === "drawing") {
    const art = unpackArt(design.art);
    if (art) return { draw: (c) => paintArt(c, art), box: PAD };
  }
  if (design.shape === "letter") {
    const letter = (Array.from(design.text.trim())[0] ?? "S").toLocaleUpperCase();
    return {
      box: 100,
      draw: (c) => {
        c.font = `400 88px ${o.fonts?.block ?? "Georgia, serif"}`;
        c.textAlign = "center";
        c.textBaseline = "alphabetic";
        c.lineWidth = 2.5;
        c.fillText(letter, 50, 84);
        c.strokeText(letter, 50, 84);
      },
    };
  }
  return motifWork(design.shape in MOTIF_OUTLINE ? (design.shape as Motif) : "heart");
}

/** Draws the art as large as the working field allows, however small it was made. */
function fitted({ draw, box, back }: Work, flip = false) {
  // Letters and tilted shapes can spill over their square, so look a little beyond it.
  const spill = box * 0.2;
  const rough = 260;
  const s = rough / (box + spill * 2);
  const found = extent(
    paint({
      width: rough,
      height: rough,
      paint: (c) => {
        c.scale(s, s);
        c.translate(spill, spill);
        draw(c);
      },
    }),
  );
  if (!found) return null;
  const at: Box = { left: found.left / s - spill, top: found.top / s - spill, width: found.width / s, height: found.height / s };
  const scale = FIELD / Math.max(at.width, at.height);
  const drawn = (work: Artist) => paint({
    width: Math.ceil(at.width * scale + EDGE * 2),
    height: Math.ceil(at.height * scale + EDGE * 2),
    paint: (c) => {
      if (flip) {
        c.translate(at.width * scale + EDGE * 2, 0);
        c.scale(-1, 1);
      }
      c.translate(EDGE, EDGE);
      c.scale(scale, scale);
      c.translate(-at.left, -at.top);
      work(c);
    },
  });
  const face = drawn(draw);
  return { face, back: back ? drawn(back) : face };
}

/** Somewhere solid enough to fix a post to, as near the middle as it can be. */
function anchor(shape: Shape, [cx, cy]: Point2): Point2 {
  let thickest = 0;
  for (const d of shape.data) if (d > thickest) thickest = d;
  const enough = Math.min(22, thickest * 0.8);
  let best: Point2 = [cx, cy], nearest = Infinity;
  for (let y = 0; y < shape.height; y += 2) {
    for (let x = 0; x < shape.width; x += 2) {
      if (shape.data[y * shape.width + x] < enough) continue;
      const away = (x - cx) ** 2 + (y - cy) ** 2;
      if (away < nearest) {
        nearest = away;
        best = [x, y];
      }
    }
  }
  return best;
}

/** Sideways middle of the weight, so a piece hung from there sits level. */
function balance(shape: Shape) {
  let sum = 0, moment = 0;
  for (let y = 0; y < shape.height; y += 2) {
    for (let x = 0; x < shape.width; x += 2) {
      if (shape.data[y * shape.width + x] < 0) continue;
      sum++;
      moment += x;
    }
  }
  return sum ? moment / sum : shape.width / 2;
}

/** One of the ready-made shapes as a single piece of metal, how big its pixels are, and the two it balances on and hangs from. */
export function motifShape(motif: Motif) {
  const { bars } = MOTIF_OUTLINE[motif];
  const { face, back } = fitted({ ...motifWork(motif), back: bars ? (c) => c.fill(new Path2D(bars)) : undefined })!;
  const shape = joined(bars ? union(face, back) : face, 30);
  const box = extent(shape)!;
  const middle = balance(shape);
  let column = Math.round(middle);
  for (let step = 0; step < shape.width / 2 && topOf(shape, column) === null; step++) {
    column = Math.round(middle) + (step % 2 ? 1 : -1) * Math.ceil(step / 2);
  }
  return {
    shape,
    scale: 1.72 / FIELD,
    origin: [middle, box.top + box.height / 2] as Point2,
    loop: [column, topOf(shape, column) ?? box.top] as Point2,
  };
}

/** Gold plate behind, and on it the shape itself, either filled with stones or puffed up and polished. */
function casting(palette: Palette, face: Shape, plate: Shape, scale: number, origin: Point2, iced: boolean, stone: number) {
  const group = new THREE.Group();
  group.add(
    relief(palette, plate, { scale, origin, depth: 0.09, bevel: 0.016 }),
    relief(palette, face, {
      scale,
      origin,
      z: 0.08,
      ...(iced ? { depth: 0.1, bevel: 0.016, stones: { radius: stone, rim: stone * 0.3 } } : { depth: 0.17, bevel: 0.14, reach: 0.27 }),
    }),
  );
  return group;
}

function shapePendant(design: Design, o: PieceOptions): Piece | null {
  const drawn = fitted(artist(design, o));
  if (!drawn) return null;
  const { face, back } = drawn;
  const palette = new Palette(o.metal, o.samples, design.stone);
  const plate = joined(grow(back, 8), 24);
  const scale = 1.72 / FIELD;
  const box = extent(plate)!;
  const middle = balance(plate);
  const origin: Point2 = [middle, box.top + box.height / 2];
  const group = new THREE.Group();
  group.add(casting(palette, face, plate, scale, origin, design.finish === "diamonds", 0.045));

  // The loop goes where there is metal nearest the balance point.
  let column = Math.round(middle);
  for (let step = 0; step < plate.width / 2 && topOf(plate, column) === null; step++) {
    column = Math.round(middle) + (step % 2 ? 1 : -1) * Math.ceil(step / 2);
  }
  const top = (origin[1] - (topOf(plate, column) ?? box.top)) * scale;
  const loop = (column - middle) * scale;
  group.add(bail(palette, loop, top + 0.115, 0.36, 0.13, 0.09));
  for (const curve of hang(loop, top + 0.21, 0.06, 1.45, Math.max(top + 1.6, 2.7))) group.add(rope(palette, curve, 0.058));

  // Tall and wide pieces both sit in the middle of the frame, with room above for the chain.
  const low = (origin[1] - box.top - box.height) * scale;
  return finish(palette, group, {
    ground: "wall",
    at: -0.14,
    width: Math.max(1.9, box.width * scale + 0.35),
    front: { turn: 0.1, lift: 0.02, height: 2.95, focus: (top + 0.55 + low) / 2 },
    side: { turn: -0.6, lift: 0.1, height: 2.2, focus: (top + 0.3 + low) / 2 },
  });
}

function shapeEarrings(design: Design, o: PieceOptions): Piece | null {
  const art = artist(design, o);
  // A letter reads the same way on both ears. Everything else faces its twin.
  const faces = [fitted(art), fitted(art, design.shape !== "letter")];
  if (!faces[0] || !faces[1]) return null;
  const palette = new Palette(o.metal, o.samples, design.stone);
  const scale = 1.02 / FIELD;
  const pair = new THREE.Group();
  ([[-0.64, 0.12, 0.24, -0.06], [0.64, -0.08, -0.3, 0.05]] as const).forEach(([x, y, turn, lean], i) => {
    const { face, back } = faces[i]!;
    const plate = joined(grow(back, 11), 30);
    const box = extent(plate)!;
    const origin: Point2 = [box.left + box.width / 2, box.top + box.height / 2];
    const [px, py] = anchor(plate, origin);
    const post = (z: number) => v((px - origin[0]) * scale, (origin[1] - py) * scale, z);
    const one = new THREE.Group();
    one.add(
      casting(palette, face, plate, scale, origin, design.finish === "diamonds", 0.041),
      wire([post(0.02), post(-0.3), post(-0.62)], 0.026, palette.metal),
    );
    one.position.set(x, y, 0);
    one.rotation.set(0, turn, lean);
    pair.add(one);
  });
  return finish(palette, pair, {
    ground: "wall",
    at: -0.62,
    width: 2.6,
    front: { turn: 0, lift: 0, height: 2.5, focus: 0 },
    side: { turn: 0.6, lift: 0.18, height: 2.4, focus: 0 },
  });
}

/** Builds whatever someone has designed. Null if there is nothing there to make. */
export function buildDesign(design: Design, base: PieceOptions): Piece | null {
  const iced = design.finish === "diamonds";
  const o: PieceOptions = {
    ...base,
    text: design.text,
    stone: design.stone,
    cut: design.cut,
    carat: (Number(design.carat) / 1.5) * USUAL_CARAT,
    halo: design.halo,
    band: design.band,
    iced,
  };
  switch (design.piece) {
    case "ring":
      return buildPiece(`${design.cut}-solitaire`, o);
    case "band":
      return buildPiece(iced ? "diamond-band" : "plain-band", o);
    case "bracelet":
      return buildPiece(iced ? "tennis-bracelet" : "gold-bangle", o);
    case "necklace":
      return buildPiece(iced ? "tennis-necklace" : "rope-chain", o);
    case "earrings":
      if (design.shape === "hoop") return buildPiece("gold-hoops", o);
      return design.shape === "stone" ? buildPiece("diamond-studs", o) : shapeEarrings(design, o);
    case "pendant":
      if (design.shape === "stone") return buildPiece("solitaire-pendant", o);
      if (design.shape === "name") return namePendant({ ...o, style: design.lettering });
      if (design.shape === "letter") return buildPiece("crown-initial", o);
      return shapePendant(design, o);
  }
}
