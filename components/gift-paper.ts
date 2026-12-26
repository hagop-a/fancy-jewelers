/** TEMPORARY, with gift-wrap.tsx: draws the wrapping paper, and the tears made in it. */

type Point = { x: number; y: number; along: number; a: number; b: number; rimA: number; rimB: number; open: number };
type Tear = { points: Point[]; length: number; fromEdge: boolean; done: boolean };

const STEP = 9;
const TILE = 88;
const between = (low: number, high: number) => low + Math.random() * (high - low);

export class GiftPaper {
  private readonly c: CanvasRenderingContext2D;
  private readonly sheet = document.createElement("canvas");
  private readonly tears: Tear[] = [];
  private width = 0;
  private height = 0;
  private widest = 0;
  private frame = 0;
  /** A coarse map of the paper, to tell how much of it is gone. */
  private readonly gone = new Set<number>();

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly tile: HTMLImageElement,
    /** How far down the ribbon crosses, which the pattern is lined up with. */
    private readonly at: () => number,
  ) {
    this.c = canvas.getContext("2d")!;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.widest = Math.min(105, 34 + Math.min(this.width, this.height) * 0.075);
    for (const el of [this.canvas, this.sheet]) {
      el.width = Math.round(this.width * dpr);
      el.height = Math.round(this.height * dpr);
    }
    const { width: w, height: h } = this;
    const c = this.sheet.getContext("2d")!;
    c.scale(dpr, dpr);
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = "#11402f";
    c.fillRect(0, 0, w, h);
    // The same places the stylesheet puts them, so nothing shifts when this takes over from it.
    const left = (((w - TILE) / 2) % TILE) - TILE;
    const top = (((h - TILE) * this.at()) % TILE) - TILE;
    for (let y = top; y < h; y += TILE) for (let x = left; x < w; x += TILE) c.drawImage(this.tile, x, y, TILE, TILE);
    const angle = (100 * Math.PI) / 180;
    const reach = (Math.abs(w * Math.sin(angle)) + Math.abs(h * Math.cos(angle))) / 2;
    const dx = Math.sin(angle) * reach;
    const dy = -Math.cos(angle) * reach;
    const folds = c.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
    folds.addColorStop(0, "rgb(255 255 255 / 0.1)");
    folds.addColorStop(0.22, "rgb(255 255 255 / 0)");
    folds.addColorStop(0.2201, "rgb(0 0 0 / 0)");
    folds.addColorStop(0.48, "rgb(0 0 0 / 0.14)");
    folds.addColorStop(0.64, "rgb(255 255 255 / 0.07)");
    folds.addColorStop(1, "rgb(0 0 0 / 0.24)");
    c.fillStyle = folds;
    c.fillRect(0, 0, w, h);
    this.draw();
  }

  /** How much of the paper has been torn away, from 0 to 1. */
  get torn() {
    const across = Math.ceil(this.width / 20);
    const down = Math.ceil(this.height / 20);
    return this.gone.size / (across * down);
  }

  start(x: number, y: number) {
    const near = Math.min(x, y, this.width - x, this.height - y) < 36;
    this.tears.push({ points: [], length: 0, fromEdge: near, done: false });
    this.add(x, y);
  }

  /** Carries the tear on to here. */
  move(x: number, y: number) {
    const tear = this.tears.at(-1);
    const last = tear?.points.at(-1);
    if (!tear || !last || tear.done) return;
    const far = Math.hypot(x - last.x, y - last.y);
    const steps = Math.floor(far / STEP);
    for (let i = 1; i <= steps; i++) {
      const t = (i * STEP) / far;
      tear.length += STEP;
      // Paper never tears quite where it is pulled.
      this.add(last.x + (x - last.x) * t + between(-1.6, 1.6), last.y + (y - last.y) * t + between(-1.6, 1.6));
    }
    if (steps) this.wake();
  }

  end() {
    const tear = this.tears.at(-1);
    if (tear) tear.done = true;
    this.wake();
  }

  private add(x: number, y: number) {
    const tear = this.tears.at(-1)!;
    tear.points.push({
      x, y, along: tear.length,
      a: between(-5, 5), b: between(-5, 5), rimA: between(3, 13), rimB: between(2, 9), open: 0,
    });
  }

  private wake() {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = () => {
    this.frame = 0;
    let moving = false;
    for (const tear of this.tears) {
      for (const point of tear.points) {
        // Narrow at the tip, opening up behind it. A tear begun mid-page comes to a point at that end as well.
        const behind = 1 - Math.exp(-(tear.length - point.along) / 150);
        const start = tear.fromEdge ? 1 : 1 - Math.exp(-(point.along + 6) / 60);
        const target = this.widest * behind * start * (tear.done ? 1.12 : 1);
        point.open += (target - point.open) * 0.16;
        if (Math.abs(target - point.open) > 0.3) moving = true;
        this.count(point);
      }
    }
    this.draw();
    if (moving) this.wake();
  };

  private count({ x, y, open }: Point) {
    const across = Math.ceil(this.width / 20);
    for (let cy = Math.max(0, Math.floor((y - open) / 20)); cy <= Math.min(this.height - 1, y + open) / 20; cy++) {
      for (let cx = Math.max(0, Math.floor((x - open) / 20)); cx <= Math.min(this.width - 1, x + open) / 20; cx++) {
        if (Math.hypot(cx * 20 + 10 - x, cy * 20 + 10 - y) < open) this.gone.add(cy * across + cx);
      }
    }
  }

  /** The outline of a tear, or of the white edge left round it. */
  private outline({ points }: Tear, rim: boolean) {
    const path = new Path2D();
    const sides: [number, number][][] = [[], []];
    points.forEach((p, i) => {
      const before = points[Math.max(0, i - 3)];
      const after = points[Math.min(points.length - 1, i + 3)];
      const dx = after.x - before.x;
      const dy = after.y - before.y;
      const size = Math.hypot(dx, dy) || 1;
      const rough = Math.min(1, p.open / 14);
      const a = p.open + (p.a + (rim ? p.rimA : 0)) * rough;
      const b = p.open + (p.b + (rim ? p.rimB : 0)) * rough;
      sides[0].push([p.x - (dy / size) * a, p.y + (dx / size) * a]);
      sides[1].push([p.x + (dy / size) * b, p.y - (dx / size) * b]);
    });
    [...sides[0], ...sides[1].reverse()].forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
    return path;
  }

  private draw() {
    const { c, width, height } = this;
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, width, height);
    c.drawImage(this.sheet, 0, 0, width, height);
    const holes = this.tears.filter((t) => t.points.length > 1).map((t) => ({ hole: this.outline(t, false), rim: this.outline(t, true) }));
    if (!holes.length) return;
    c.lineJoin = "round";
    // The paper lifts a little beside the tear, then shows its white inside along the edge.
    for (const { rim } of holes) {
      for (const [size, dark] of [[26, 0.07], [14, 0.1], [5, 0.16]]) {
        c.strokeStyle = `rgb(0 0 0 / ${dark})`;
        c.lineWidth = size;
        c.stroke(rim);
      }
    }
    c.fillStyle = "#f6f2e8";
    for (const { rim } of holes) c.fill(rim);
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "#000";
    for (const { hole } of holes) c.fill(hole);
    // Its shadow on the page underneath.
    c.globalCompositeOperation = "destination-over";
    for (const { hole } of holes) {
      for (const [size, dark] of [[4, 0.05], [9, 0.045], [15, 0.04], [22, 0.03], [30, 0.022], [39, 0.016]]) {
        c.strokeStyle = `rgb(0 0 0 / ${dark})`;
        c.lineWidth = size;
        c.stroke(hole);
      }
    }
    c.globalCompositeOperation = "source-over";
  }

  /** Copies the paper as it is now, tears and all, with its white inside showing along `seam`, given in percentages. */
  copyTo(canvas: HTMLCanvasElement, seam: [number, number][]) {
    canvas.width = this.canvas.width;
    canvas.height = this.canvas.height;
    const c = canvas.getContext("2d")!;
    c.drawImage(this.canvas, 0, 0);
    // Only where there is still paper.
    c.globalCompositeOperation = "source-atop";
    c.strokeStyle = "#f6f2e8";
    c.lineWidth = Math.max(10, this.width * 0.012) * (canvas.width / this.width);
    c.beginPath();
    for (const [x, y] of seam) c.lineTo((x / 100) * canvas.width, (y / 100) * canvas.height);
    c.stroke();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
  }
}
