import * as THREE from "three";
import type { Motif } from "@/lib/custom/motifs";
import type { Step } from "@/lib/films";
import type { Cut } from "@/lib/jewel/cuts";
import { clamp, pulse, smooth, span, TAU } from "@/lib/jewel/math";
import type { Metal } from "@/lib/jewel/metals";
import { distanceFor, Stage } from "@/lib/jewel/stage";
import { blendMetal, metalColor } from "@/lib/jewel/studio";

/** What the page asks of an animation. Progress runs from 0, at the top of the page, to 1 at the end of it. */
export interface FilmScene {
  readonly stage: Pick<Stage, "room">;
  /** Gets everything ready to draw before it is needed. */
  warm(): Promise<void>;
  frame(progress: number, seconds: number): void;
  /** Redraws the last picture, when nothing is moving. */
  refresh(): void;
  /** Where the mouse is, from -1 to 1 each way. */
  point(x: number, y: number): void;
  /** Whether a point on the canvas is on something that can be pressed. */
  touches(x: number, y: number): boolean;
  twirl(): void;
  /** Turns the finished piece by hand, this far from facing us, or lets go of it. */
  steer?(angle: number | null): void;
  setCut(cut: Cut): void;
  setMetal(metal: Metal): void;
  /** What someone has typed, where the animation can make that. */
  setName?(name: string): void;
  /** The shape someone has picked, where the animation can make that. */
  setShape?(shape: Motif): void;
  /** Where the lines of text and the buttons under the headline are, for things that have to go round them: left, top, right and bottom, in pixels. */
  around?(words: number[][]): void;
  /** Where the headline is going to part, for things that fall through it. */
  opening?(gap: Gap): void;
  /** Does whatever pressing that place on the canvas should do. Left out, it is spun. */
  tap?(x: number, y: number): void;
  dispose(): void;
  /** How dark the page is just now, from 0 to 1. The words over it turn light to match. */
  readonly night?: number;
  /** How the sheet the words are on lies just now, as a CSS transform from its top left corner. Null while it is flat in front of us. */
  readonly sheet?: string | null;
}

/** A gap in the headline, in pixels: where its middle is, how far it goes to each side of that, and the top and the bottom of the words. */
export type Gap = { x: number; half: number; top: number; bottom: number };

export type FilmSceneClass = new (host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) => FilmScene;

/** Matches --gutter in globals.css, so things can line up with the words. */
export const gutter = (width: number) => clamp(width * 0.05, 20, 80);

/** Steady pseudo-random numbers from 0 to 1, so a scene is the same every time. */
export const chance = (i: number, salt = 0) => {
  const x = Math.sin(i * 127.1 + salt * 311.7 + 17.3) * 43758.5453;
  return x - Math.floor(x);
};

/** Rays per pixel for the stones. Phones draw at high density already; bigger, coarser screens need the extra ones. */
export const samplesHere = () => (window.devicePixelRatio >= 2 ? (window.innerWidth < 900 ? 1 : 2) : 4);

/** What every animation has in common: a stage, the pointer, a spin when pressed, and metal that changes colour. */
export abstract class BaseScene implements FilmScene {
  readonly stage: Stage;
  protected time = 0;
  /** The pointer, eased. */
  protected readonly pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  /** A spin from being pressed: how far there is still to turn, and how fast it is going. */
  protected readonly whirl = { left: 0, speed: 0 };
  /** Everything to recolour when another metal is chosen. */
  protected metals: THREE.MeshStandardMaterial[] = [];
  protected settings: THREE.Color[] = [];
  protected metal: Metal = "yellow";
  protected cut: Cut = "round";
  /** The captions that go with it, so things can keep out of their way. */
  protected readonly steps: readonly Step[] = [];
  /** When the headline goes. */
  protected readonly leave: readonly [number, number] = [0.02, 0.05];
  /** How much of the headline, and of a caption, is showing just now. */
  private readonly words = { headline: 1, caption: 0 };
  /** Progress on this frame, and on the one before it. That is -1 until there has been one. */
  protected progress = 0;
  protected before = -1;
  private ready = false;
  private readonly target = new THREE.Color();
  private readonly garbage: { dispose(): void }[] = [];

  constructor(
    host: HTMLElement,
    protected readonly still: boolean,
    onContext?: (alive: boolean) => void,
  ) {
    this.stage = new Stage(host, { onResize: () => this.ready && this.refresh(), onContext });
  }

  /** Call at the end of the constructor, once there is something to draw. */
  protected done() {
    this.ready = true;
  }

  /** Marks something to be freed along with the scene. */
  protected keep<T extends { dispose(): void }>(thing: T): T {
    this.garbage.push(thing);
    return thing;
  }

  protected abstract draw(progress: number, seconds: number): void;

  async warm() {
    const all: [THREE.Object3D, boolean][] = [];
    this.stage.scene.traverse((o) => all.push([o, o.visible]));
    for (const [o] of all) o.visible = true;
    const ready = this.stage.renderer.compileAsync(this.stage.scene, this.stage.camera);
    for (const [o, visible] of all) o.visible = visible;
    await ready;
  }

  frame(p: number, dt: number) {
    if (!this.still) this.time += dt;
    const { pointer, whirl } = this;
    const ease = 1 - Math.exp(-dt * 4);
    pointer.x += (pointer.tx - pointer.x) * ease;
    pointer.y += (pointer.ty - pointer.y) * ease;
    if (whirl.left && !this.held) {
      // Gathers speed, then eases to a stop.
      const pull = 3.4;
      const steps = Math.max(1, Math.ceil(dt / 0.01));
      for (let i = 0; i < steps; i++) {
        const h = dt / steps;
        whirl.speed += (pull * pull * whirl.left - 2 * pull * whirl.speed) * h;
        whirl.left -= whirl.speed * h;
      }
      if (Math.abs(whirl.left) < 0.001 && Math.abs(whirl.speed) < 0.01) whirl.left = whirl.speed = 0;
    }
    const blend = this.still ? 1 : 1 - Math.exp(-dt * 6);
    for (const metal of this.metals) blendMetal(metal, this.metal, blend);
    this.target.copy(metalColor(this.metal));
    for (const setting of this.settings) setting.lerp(this.target, blend);
    this.words.headline = this.still ? 0 : 1 - smooth(span(p, ...this.leave));
    this.words.caption = this.still ? 0 : Math.max(0, ...this.steps.map(({ from, to }) => pulse(p, from - 0.035, from + 0.004, to - 0.012, to + 0.02)));
    this.progress = p;
    this.draw(p, dt);
    this.stage.render();
    if (!this.still) this.stage.pace(dt);
    this.before = p;
  }

  refresh() {
    if (this.still) this.frame(1, 0);
  }

  point(x: number, y: number) {
    this.pointer.tx = x;
    this.pointer.ty = y;
  }

  touches(x: number, y: number): boolean {
    void x;
    void y;
    return false;
  }

  /** Two whole turns, so it comes to rest just as it was. Pressing again adds more. */
  twirl() {
    if (this.held) return;
    this.whirl.left = Math.min(this.whirl.left + TAU * 2, TAU * 6);
  }

  steer(angle: number | null) {
    this.held = angle !== null;
    this.whirl.speed = 0;
    this.whirl.left = -(angle ?? 0);
  }
  private held = false;

  setMetal(metal: Metal) {
    this.metal = metal;
  }

  setCut(cut: Cut) {
    this.cut = cut;
  }

  /** How tall the screen is for its width: 0 on a computer, 1 on a phone. */
  protected get tall() {
    return clamp((1.15 - this.stage.camera.aspect) / 0.4);
  }

  /** How low the screen is for its width: 1 on a phone held sideways. */
  protected get low() {
    return clamp((560 - this.stage.height) / 140) * (1 - this.tall);
  }

  /** The height that has to be in shot for both of these to fit. */
  protected fit(height: number, width: number) {
    return Math.max(height, width / this.stage.camera.aspect);
  }

  /**
   * Slides the picture over to leave room for the words: to the right on a computer, upward on a phone. By the time the
   * last ones come in, the finished ring fits above them. `ring` is how tall it is, for a camera set up by shoot().
   * Standing still, the picture has a place of its own beside the words, so it stays in the middle.
   */
  protected aside(amount: number, ring = 2.62) {
    const { stage, tall } = this;
    const k = this.still ? 0 : amount;
    stage.compose((0.17 + this.further * this.low) * k * (1 - tall), 0.13 * k * tall, this.ending, ring / this.shot.height);
  }
  /** How much further over it goes on a phone held sideways, for something wider than a ring. */
  protected readonly further: number = 0;

  /** 0 while there are captions, 1 once the last words are in. */
  protected get ending() {
    const last = this.steps[this.steps.length - 1].to;
    return this.still ? 0 : smooth(span(this.progress, last - 0.02, last + 0.035));
  }

  /** Looks straight at a point from the front, with this much of the world from top to bottom. */
  protected shoot(at: THREE.Vector3, height: number) {
    const { camera } = this.stage;
    camera.position.set(at.x, at.y, at.z + distanceFor(height));
    camera.up.set(0, 1, 0);
    camera.lookAt(at);
    this.shot.at.copy(at);
    this.shot.height = height;
  }
  private readonly shot = { at: new THREE.Vector3(), height: 1 };

  /**
   * The place in the world that is seen at a point on the screen, from -1 to 1 each way, `z` nearer than
   * what the camera is looking at. For a camera set up by shoot(), before anything is moved aside.
   */
  protected spot(x: number, y: number, z: number, to: THREE.Vector3) {
    const { at, height } = this.shot;
    const near = (distanceFor(height) - z) / distanceFor(height);
    const half = (height / 2) * near;
    return to.set(at.x + x * half * this.stage.camera.aspect, at.y + y * half, at.z + z);
  }

  /** How clear a place in the world is of the words on the page: 0 is right behind them. Call once the camera is set. */
  protected clear(at: THREE.Vector3) {
    const { headline, caption } = this.words;
    if (!headline && !caption) return 1;
    const { stage, tall } = this;
    const p = this.probe.a.copy(at).project(stage.camera);
    // The headline and what is under it fill the lower half. Captions sit at the left, or on a phone along the bottom.
    let over = headline * smooth(span(p.y, 0.16, 0.05));
    if (caption && tall < 1) {
      const right = (2 * (gutter(stage.width) + Math.min(stage.width * 0.27, 440))) / stage.width - 1;
      over = Math.max(over, caption * (1 - tall) * smooth(span(p.x, right + 0.16, right - 0.02)) * smooth(span(Math.abs(p.y), 0.66, 0.44)));
    }
    return 1 - over;
  }

  /** Whether a point on the canvas is within `radius` of a place in the world. */
  protected near(x: number, y: number, at: THREE.Vector3, radius: number) {
    const { stage } = this;
    const { a, b } = this.probe;
    a.copy(at);
    b.setFromMatrixColumn(stage.camera.matrixWorld, 0).multiplyScalar(radius).add(a);
    a.project(stage.camera);
    b.project(stage.camera);
    const reach = Math.max(28, (Math.abs(b.x - a.x) * stage.width) / 2);
    return Math.hypot(((a.x + 1) * stage.width) / 2 - x, ((1 - a.y) * stage.height) / 2 - y) < reach;
  }
  private readonly probe = { a: new THREE.Vector3(), b: new THREE.Vector3() };

  dispose() {
    this.stage.release();
    this.garbage.forEach((thing) => thing.dispose());
    this.stage.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line)) return;
      o.geometry.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
      for (const material of Array.isArray(o.material) ? o.material : [o.material]) material.dispose();
    });
    this.stage.dispose();
  }
}
