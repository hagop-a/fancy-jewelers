import type { Design } from "@/lib/custom/design";
import { lettering, loadLettering } from "@/lib/fonts";
import { buildDesign } from "./custom";
import { clamp, smoother } from "./math";
import type { Metal } from "./metals";
import type { Band, NameStyle } from "./names";
import { buildPiece, namePendant, type Piece } from "./pieces";
import { PieceSet } from "./set";
import { Stage } from "./stage";

/** What to show: a piece from the case, made a particular way, or something a customer designed. */
export type Look = { metal: Metal; text?: string } & (
  | { slug: string; style?: NameStyle; iced?: boolean; band?: Band; design?: undefined }
  | { design: Design; slug?: undefined }
);

/** Everything about a look except its metal, which can change without rebuilding. */
const make = (look: Look) => JSON.stringify({ ...look, metal: undefined });

/** Seconds for a new piece to cool and be set. While someone is typing it goes quicker. */
const ENTRANCE = { slow: 2, quick: 1.1 };

/** The height pendants swing from, above the middle of the frame. */
const HOOK = 2.4;

/** A piece you can turn by dragging. Pendants swing from their chain when changed. */
export class Viewer {
  private readonly stage: Stage;
  private set: PieceSet | null = null;
  /** The piece before, kept until the new one has been drawn once so that shaders they share aren't made twice. */
  private retired: PieceSet | null = null;
  private look: Look | null = null;
  private frameId = 0;
  private last = 0;
  private time = 0;
  private running = false;
  private turn = 0;
  private lift = 0;
  private turnSpeed = 0;
  private dragging: { id: number; x: number; y: number } | null = null;
  private touched = false;
  private close = 0;
  private closeTo = 0;
  private swing = 0;
  private swingSpeed = 0;
  /** How far through its entrance the piece is, and how long that takes. */
  private entrance = 1;
  private entranceTime = ENTRANCE.slow;
  /** Holds the first piece as it came from the mould until it is in full view. */
  private waiting: boolean;
  private request = 0;
  private gone = false;
  private readonly offs: (() => void)[] = [];

  constructor(
    private readonly host: HTMLElement,
    private readonly still: boolean,
    /** Off where a finished picture is already on the page, which the first piece has to match. */
    private readonly firstEntrance = false,
    onContext?: (alive: boolean) => void,
  ) {
    this.waiting = firstEntrance;
    this.stage = new Stage(host, { onResize: () => this.still && this.draw(0), onContext });
    const on = <K extends keyof HTMLElementEventMap>(type: K, run: (e: HTMLElementEventMap[K]) => void) => {
      host.addEventListener(type, run);
      this.offs.push(() => host.removeEventListener(type, run));
    };
    on("pointerdown", (e) => {
      if (e.button !== 0 || this.dragging) return;
      this.dragging = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.touched = true;
      this.turnSpeed = 0;
      host.setPointerCapture(e.pointerId);
    });
    on("pointermove", (e) => {
      const from = this.dragging;
      if (!from || from.id !== e.pointerId) return;
      const dx = ((e.clientX - from.x) / host.clientWidth) * 3.4;
      const dy = ((e.clientY - from.y) / host.clientHeight) * 1.6;
      from.x = e.clientX;
      from.y = e.clientY;
      this.turn += dx;
      this.turnSpeed = dx * 60;
      // Touch drags also scroll the page, so only a mouse tilts the piece.
      if (e.pointerType === "mouse") this.lift += dy;
      this.limit();
      if (this.still) this.draw(0);
    });
    const release = (e: PointerEvent) => {
      if (this.dragging?.id === e.pointerId) this.dragging = null;
    };
    on("pointerup", release);
    on("pointercancel", release);
  }

  private limit() {
    const piece = this.set?.piece;
    if (!piece) return;
    if (piece.ground === "wall") {
      this.turn = clamp(this.turn, -1.05, 1.05);
      this.lift = clamp(this.lift, -0.45, 0.45);
    } else {
      this.lift = clamp(this.lift, -piece.front.lift + 0.08, 1.35 - piece.front.lift);
    }
  }

  /** Shows a piece. A change of metal alone flows across; anything else rebuilds it. */
  async show(look: Look) {
    const before = this.look;
    this.look = look;
    if (before && this.set && make(before) === make(look)) {
      if (this.still) {
        this.set!.recolor(look.metal, 1);
        this.draw(0);
      }
      return;
    }

    const request = ++this.request;
    // While someone is typing or drawing, wait for a short pause instead of rebuilding at every step.
    const same = this.set && before?.slug === look.slug && before?.design?.piece === look.design?.piece;
    const typing = Boolean(same && (before?.text !== look.text || before?.design?.art !== look.design?.art));
    await Promise.all([loadLettering(look.text), typing && new Promise((done) => setTimeout(done, 110))]);
    if (this.gone || request !== this.request) return;
    // Its metal may have been changed again in the meantime, which doesn't count as a new request.
    look = this.look;
    const samples = window.devicePixelRatio >= 2 ? 2 : 4;
    const options = { metal: look.metal, samples: samples as 2 | 4, fonts: lettering, text: look.text };
    let piece: Piece | null;
    if (look.design) piece = buildDesign(look.design, options);
    else if (look.slug === "name-pendant") piece = namePendant({ ...options, style: look.style, iced: look.iced });
    else piece = buildPiece(look.slug, { ...options, band: look.band });
    if (!piece) return;
    const next = new PieceSet(this.stage, piece);
    await next.ready();
    if (this.gone || request !== this.request) {
      next.dispose();
      return;
    }
    const first = !this.set;
    this.retired?.dispose();
    this.retired = this.set;
    this.retired?.remove();
    this.set = next;
    next.place();
    if (this.still) next.recolor(this.look.metal, 1);
    this.entrance = this.still || (first && !this.firstEntrance) ? 1 : 0;
    this.entranceTime = typing ? ENTRANCE.quick : ENTRANCE.slow;
    if (this.entrance < 1) piece.arrive(0);
    if (piece.ground === "wall" && !this.still) this.swingSpeed += first ? 0.5 : 0.34 * (this.swingSpeed >= 0 ? 1 : -1);
    if (this.still) this.draw(0);
    this.host.dataset.ready = "true";
  }

  /** 0 for the whole piece, 1 for the close-up. */
  focus(closeUp: boolean) {
    this.closeTo = closeUp ? 1 : 0;
    this.touched = true;
    this.turn = 0;
    this.lift = 0;
    this.turnSpeed = 0;
    if (this.still) {
      this.close = this.closeTo;
      this.draw(0);
    }
  }

  /** A picture of the finished piece, square on, as a data URL. With `cutout` it is just as it is being held, with no background. */
  snapshot({ cutout = false } = {}): string | null {
    const { set, stage } = this;
    if (!set) return null;
    set.piece.arrive(1);
    if (!cutout) set.frame(set.piece.front);
    set.render();
    const from = stage.canvas;
    const side = Math.min(from.width, from.height, cutout ? 560 : 1200);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const c = canvas.getContext("2d")!;
    if (!cutout) {
      c.fillStyle = "#ebeded";
      c.fillRect(0, 0, side, side);
    }
    const scale = side / Math.min(from.width, from.height);
    c.drawImage(from, (side - from.width * scale) / 2, (side - from.height * scale) / 2, from.width * scale, from.height * scale);
    if (this.still) this.draw(0);
    return cutout ? canvas.toDataURL("image/webp", 0.85) : canvas.toDataURL("image/jpeg", 0.88);
  }

  /** It can be seen now, so the first piece can be finished. */
  begin() {
    this.waiting = false;
  }

  start() {
    if (this.running || this.still) return;
    this.running = true;
    this.last = performance.now();
    this.frameId = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frameId);
  }

  private readonly tick = (now: number) => {
    if (!this.running) return;
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    this.draw(dt);
    this.stage.pace(dt);
    this.frameId = requestAnimationFrame(this.tick);
  };

  private draw(dt: number) {
    const { set } = this;
    if (!set || !this.look) return;
    this.time += dt;
    if (dt) set.recolor(this.look.metal, 1 - Math.exp(-dt * 6));
    if (dt && this.entrance < 1 && !this.waiting) {
      this.entrance = Math.min(1, this.entrance + dt / this.entranceTime);
      set.piece.arrive(this.entrance);
    }

    if (!this.dragging && dt) {
      this.turn += this.turnSpeed * dt;
      this.turnSpeed *= Math.exp(-dt * 3.2);
      this.limit();
    }
    this.close += (this.closeTo - this.close) * (dt ? 1 - Math.exp(-dt * 4.5) : 1);

    const wall = set.piece.ground === "wall";
    const idle = this.still ? 0 : this.touched ? 0.35 : 1;
    const sway = Math.sin(this.time * 0.55) * (wall ? 0.16 : 0.32) * idle;
    const { front, side } = set.piece;
    const pose = set.blend(front, side, smoother(clamp(this.close)));
    set.frame(pose, this.turn + sway, this.lift);

    if (wall && dt) {
      // A damped pendulum, stepped finely enough to stay stable at low frame rates.
      const steps = Math.ceil(dt / 0.008);
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        this.swingSpeed += (-26 * this.swing - 1.9 * this.swingSpeed) * h;
        this.swing += this.swingSpeed * h;
      }
      set.pivot.rotation.z = this.swing;
      set.pivot.position.set(HOOK * Math.sin(this.swing), HOOK - HOOK * Math.cos(this.swing), 0);
    }
    set.render();
    this.retired?.dispose();
    this.retired = null;
  }

  dispose() {
    this.gone = true;
    this.stop();
    this.offs.forEach((off) => off());
    this.stage.release();
    this.retired?.dispose();
    this.set?.dispose();
    this.retired = this.set = null;
    this.stage.dispose();
    delete this.host.dataset.ready;
  }
}
