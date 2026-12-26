import { PAD, simplify, type Dot } from "./art";

/**
 * Finds the shape in a picture: a logo, a sketch on paper, a silhouette. It all
 * happens in the browser, so the picture goes nowhere until it is sent to Sam.
 */

/** Pixels across the copy that gets traced, inside a clear border. */
const SIZE = 340;
const BORDER = 10;
const FULL = SIZE + BORDER * 2;

export type Picture = {
  name: string;
  /** A copy small enough to send, as a data URL. */
  preview: string;
  /** How different each pixel is from the background, 0 to 255. */
  contrast: Float32Array;
  /** The level that best splits the shape from the background. */
  level: number;
};

export class UnreadablePicture extends Error {}

export async function openPicture(file: File): Promise<Picture> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new UnreadablePicture(file.type || file.name);
  }
  try {
    return { name: file.name, preview: previewOf(image), ...contrastOf(image) };
  } finally {
    image.close();
  }
}

function previewOf(image: ImageBitmap) {
  const scale = Math.min(1, 1100 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.84);
}

function contrastOf(image: ImageBitmap) {
  const scale = SIZE / Math.max(image.width, image.height);
  const w = Math.max(1, Math.round(image.width * scale));
  const h = Math.max(1, Math.round(image.height * scale));
  const left = Math.round((FULL - w) / 2), top = Math.round((FULL - h) / 2);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.imageSmoothingQuality = "high";
  c.drawImage(image, 0, 0, w, h);
  const { data } = c.getImageData(0, 0, w, h);

  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 128) clear++;
  const seeThrough = clear > w * h * 0.03;

  // Without transparency, whatever runs along the edges is taken to be the background.
  const edge: number[][] = [[], [], []];
  const look = (x: number, y: number) => {
    for (let k = 0; k < 3; k++) edge[k].push(data[(y * w + x) * 4 + k]);
  };
  for (let x = 0; x < w; x++) {
    look(x, 0);
    look(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    look(0, y);
    look(w - 1, y);
  }
  const back = edge.map((values) => values.sort((a, b) => a - b)[values.length >> 1]);

  const contrast = new Float32Array(FULL * FULL);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const away = Math.hypot((data[i] - back[0]) * 0.55, (data[i + 1] - back[1]) * 0.75, (data[i + 2] - back[2]) * 0.4);
      contrast[(y + top) * FULL + x + left] = seeThrough ? data[i + 3] : Math.min(255, away);
    }
  }
  blur(contrast);
  blur(contrast);
  return { contrast, level: seeThrough ? 128 : split(contrast) };
}

function blur(field: Float32Array) {
  const source = field.slice();
  for (let y = 1; y < FULL - 1; y++) {
    for (let x = 1; x < FULL - 1; x++) {
      const i = y * FULL + x;
      field[i] =
        (source[i] * 4 +
          (source[i - 1] + source[i + 1] + source[i - FULL] + source[i + FULL]) * 2 +
          source[i - FULL - 1] + source[i - FULL + 1] + source[i + FULL - 1] + source[i + FULL + 1]) / 16;
    }
  }
}

/** The level that leaves the two sides most alike within themselves (Otsu's method). */
function split(values: Float32Array) {
  const bins = new Float64Array(256);
  for (const value of values) bins[Math.min(255, Math.round(value))]++;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * bins[i];
  let below = 0, belowSum = 0, best = 0, at = 40;
  for (let i = 0; i < 256; i++) {
    below += bins[i];
    const above = values.length - below;
    if (!below || !above) continue;
    belowSum += i * bins[i];
    const gap = belowSum / below - (sum - belowSum) / above;
    const between = below * above * gap * gap;
    if (between > best) {
      best = between;
      at = i;
    }
  }
  return Math.max(14, at + 0.5);
}

/**
 * Outlines of the shape, on the drawing pad. `keep` runs from 0 (only the strongest
 * marks) to 1 (faint ones too), and `swap` trades the shape for its background.
 */
export function traceEdges(picture: Picture, keep: number, swap: boolean): Dot[][] {
  const level = Math.max(6, picture.level * Math.pow(3.2, (0.5 - keep) * 2));
  const field = new Float32Array(FULL * FULL).fill(-1);
  for (let y = BORDER - 3; y < FULL - BORDER + 3; y++) {
    for (let x = BORDER - 3; x < FULL - BORDER + 3; x++) {
      const value = (picture.contrast[y * FULL + x] - level) / level;
      field[y * FULL + x] = swap ? -value : value;
    }
  }
  tidy(field);
  return loops(field)
    .map((loop) => simplify(loop.map(([x, y]): Dot => [(x / FULL) * PAD, (y / FULL) * PAD]), 1))
    .filter((loop) => loop.length > 3);
}

/** Drops specks, and fills pinholes, too small to cast. */
function tidy(field: Float32Array) {
  const seen = new Uint8Array(field.length);
  const least = FULL * FULL * 0.0009;
  const stack: number[] = [];
  for (let start = 0; start < field.length; start++) {
    if (seen[start]) continue;
    const solid = field[start] >= 0;
    const patch: number[] = [];
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      patch.push(i);
      const x = i % FULL;
      for (const j of [x > 0 ? i - 1 : -1, x < FULL - 1 ? i + 1 : -1, i - FULL, i + FULL]) {
        if (j < 0 || j >= field.length || seen[j] || field[j] >= 0 !== solid) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
    if (patch.length < least) for (const i of patch) field[i] = solid ? -1 : 1;
  }
}

/** Walks round every edge where the field crosses zero, returning closed loops (marching squares). */
function loops(field: Float32Array): Dot[][] {
  // Each crossing is named by the grid edge it lies on: even for across, odd for down.
  const at = new Map<number, Dot>();
  const next = new Map<number, number[]>();
  const across = (x: number, y: number) => {
    const id = (y * FULL + x) * 2;
    if (!at.has(id)) {
      const a = field[y * FULL + x], b = field[y * FULL + x + 1];
      at.set(id, [x + a / (a - b), y]);
    }
    return id;
  };
  const down = (x: number, y: number) => {
    const id = (y * FULL + x) * 2 + 1;
    if (!at.has(id)) {
      const a = field[y * FULL + x], b = field[(y + 1) * FULL + x];
      at.set(id, [x, y + a / (a - b)]);
    }
    return id;
  };
  const link = (a: number, b: number) => {
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
  };
  for (let y = 0; y < FULL - 1; y++) {
    for (let x = 0; x < FULL - 1; x++) {
      const i = y * FULL + x;
      const tl = field[i] >= 0, tr = field[i + 1] >= 0, bl = field[i + FULL] >= 0, br = field[i + FULL + 1] >= 0;
      const kind = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
      if (!kind || kind === 15) continue;
      const top = () => across(x, y), bottom = () => across(x, y + 1), left = () => down(x, y), right = () => down(x + 1, y);
      switch (kind) {
        case 8: case 7: link(top(), left()); break;
        case 4: case 11: link(top(), right()); break;
        case 2: case 13: link(bottom(), right()); break;
        case 1: case 14: link(bottom(), left()); break;
        case 12: case 3: link(left(), right()); break;
        case 9: case 6: link(top(), bottom()); break;
        case 10: link(top(), right()); link(bottom(), left()); break;
        case 5: link(top(), left()); link(bottom(), right()); break;
      }
    }
  }
  const found: Dot[][] = [];
  const used = new Set<number>();
  for (const start of at.keys()) {
    if (used.has(start)) continue;
    const loop: Dot[] = [];
    let here: number | undefined = start;
    while (here !== undefined) {
      used.add(here);
      loop.push(at.get(here)!);
      here = next.get(here)?.find((n) => !used.has(n));
    }
    if (loop.length > 8) found.push(loop);
  }
  return found;
}
