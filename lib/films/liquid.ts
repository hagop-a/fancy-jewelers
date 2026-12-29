import gsap from "gsap";
import * as THREE from "three";
import type { Motif } from "@/lib/custom/motifs";
import { lettering, loadLettering } from "@/lib/fonts";
import { motifShape } from "@/lib/jewel/custom";
import { clamp, lerp, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { Palette, rope } from "@/lib/jewel/parts";
import { bail, hang } from "@/lib/jewel/pieces";
import { grow, joined, paint } from "@/lib/jewel/relief";
import { SoftShadow } from "@/lib/jewel/shadow";
import { createMetal, studioTilt } from "@/lib/jewel/studio";
import { films } from ".";
import { Bar, Flow, Form, Trip } from "./flow";
import { BaseScene, chance, gutter, samplesHere } from "./scene";
import { Flock, Setting, type Perch } from "./swirl";

/** At the top of the page the picture is this many units high. The line under the headline is a third of the way up. */
const PAGE = 3.7;
const LINE = -0.16 * PAGE;
/** Each shape is this much further down the page than the one before. */
const NEXT = 3.9;
/** What it is poured into on the way. Whoever is watching picks the last one. */
const ALONG: readonly Motif[] = ["butterfly", "crown"];
const FIRST_PICK: Motif = "heart";
/** When the gold runs from each to the next, when the diamonds land on it, and when they let go again. */
const POURS = [[0.035, 0.18], [0.3, 0.435], [0.522, 0.65], [0.737, 0.862]] as const;
const LANDS = [[0.172, 0.25], [0.422, 0.49], [0.638, 0.705], [0.85, 0.915]] as const;
const GOES = [[0.282, 0.325], [0.505, 0.545], [0.72, 0.76]] as const;
/** We go down the page with it, a little behind the first of it. */
const DOWN = track([[0, 0], [0.04, 0], [0.165, 1], [0.305, 1], [0.425, 2], [0.527, 2], [0.64, 3], [0.742, 3], [0.852, 4], [1, 4]]);
const HEIGHT = track([[0, PAGE], [0.04, PAGE], [0.165, 3.15], [0.3, 3.05], [0.36, 3.5], [0.435, 2.85], [0.52, 2.8], [0.585, 3.4], [0.65, 2.75], [0.735, 2.7], [0.8, 3.4], [0.87, 3.05], [1, 3.05]]);
const WIDTH = track([[0, 0], [0.04, 0], [0.165, 2.95], [0.3, 2.95], [0.435, 2.3], [1, 2.3]]);

/** One shape on the page, with the places for its diamonds, and where its chain goes. */
type Stop = { form: Form; set: Setting; loop: [number, number]; of?: Motif };

/** The bar under the headline melts, and is poured down the page from one shape into the next. */
export class Liquid extends BaseScene {
  protected readonly steps = films.liquid.steps;
  protected readonly further = 0.05;
  private readonly clock = { value: 0 };
  private readonly flow = new Flow(this.clock);
  private readonly flock = new Flock(samplesHere());
  /** Only this many of the diamonds go along with it. The others stay in the swirl. */
  private readonly along = 150;
  private readonly palette = new Palette("yellow", samplesHere());
  private readonly metalwork = createMetal("yellow", { roughness: 0.11 });
  private readonly shadow = new SoftShadow({ width: 11, height: 8, range: 1.6, blur: 0.22, opacity: 0.42, resolution: 768 });
  /** Where each shape is. The last of them can be turned. */
  private readonly spots = [1, 2, 3, 4].map((k) => {
    const spot = new THREE.Group();
    spot.position.y = -NEXT * k;
    return spot;
  });
  private readonly piece = this.spots[3];
  private readonly hanger = new THREE.Group();
  private solid = new THREE.Group();
  private stops: Stop[] = [];
  private trips: Trip[] = [];
  private laid = "";
  private wanted = FIRST_PICK;
  /** One shape being melted into another, once someone has picked it. */
  private readonly act = { away: 0, up: 0, run: 0, cold: 0 };
  private recast: { trip: Trip; next: Stop; turn: gsap.core.Timeline } | null = null;
  private readonly s = { a: new THREE.Vector3(), look: new THREE.Vector3(), q: new THREE.Quaternion() };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, flow, flock, palette, hanger, piece } = this;
    stage.light("wall");
    hanger.add(bail(palette, 0, 0.1, 0.34, 0.12, 0.09));
    for (const curve of hang(0, 0.19, 0.06, 2.9, 5.4)) hanger.add(rope(palette, curve, 0.052));
    piece.add(this.solid, hanger);
    stage.scene.add(...this.spots, flow.mesh, flow.shade, flock.small, flock.big, this.shadow.mesh);
    this.metals = [flow.mesh.material, this.metalwork, palette.metal, palette.links];
  }

  async warm() {
    await loadLettering("Fancy");
    this.stops = [this.word("Fancy"), ...ALONG.map((motif, k) => this.motif(motif, k + 1)), this.motif(this.wanted, 3)];
    for (let k = 1; k < this.stops.length; k++) {
      // Each takes a moment to work out, so other things get a turn in between.
      await new Promise((go) => setTimeout(go));
      this.trips[k] = this.trip(this.stops[k - 1].form, this.stops[k].form, k);
    }
    this.show();
    this.done();
    await super.warm();
  }

  /** The gold running from one shape down into the next. */
  private trip(from: Form, to: Form, k: number) {
    return new Trip({ rest: from, x: 0, y: -NEXT * k }, { rest: to, x: 0, y: -NEXT * (k + 1) }, 4);
  }

  private stop(form: Form, k: number, loop: [number, number] = [0, form.top]): Stop {
    return { form, loop, set: new Setting(form.spots, this.spots[k], this.rest, this.flock.count, (i) => chance(i, 61) * TAU, this.along) };
  }

  /** The middle of each letter, across. A stream comes down on every one. */
  private letters: number[] = [];

  private word(text: string) {
    const probe = document.createElement("canvas").getContext("2d")!;
    const font = `400 300px ${lettering.script}, cursive`;
    probe.font = font;
    const m = probe.measureText(text);
    const pad = 60, width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight + pad * 2), height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + pad * 2);
    const face = paint({
      width,
      height,
      paint: (c) => {
        c.font = font;
        c.lineWidth = 20;
        c.fillText(text, pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent);
        c.strokeText(text, pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent);
      },
    });
    const scale = 2.6 / (width - pad * 2);
    this.letters = [...text].map((letter, k) => (pad + m.actualBoundingBoxLeft + probe.measureText(text.slice(0, k)).width + probe.measureText(letter).width * (k ? 0.5 : 0.56) - width / 2) * scale);
    return this.stop(
      new Form(joined(grow(face, 1), 24), { scale, origin: [width / 2, height / 2], round: { high: 0.085, wide: 0.1 }, depth: 0.11, stone: { radius: 0.03, rim: 0.03 } }), 0,
    );
  }

  private motif(motif: Motif, k: number): Stop {
    const { shape, scale, origin, loop } = motifShape(motif);
    const form = new Form(shape, { scale, origin, round: { high: 0.14, wide: 0.27 }, depth: 0.17, stone: { radius: 0.036, rim: 0.034 } });
    return { ...this.stop(form, k, [(loop[0] - origin[0]) * scale, (origin[1] - loop[1]) * scale]), of: motif };
  }

  /** Makes the last shape in solid metal, so that it can hang and be turned. */
  private show() {
    const { piece } = this;
    piece.remove(this.solid);
    this.solid.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    this.solid = this.stops[3].form.solid(this.metalwork);
    piece.add(this.solid);
  }

  setShape(shape: Motif) {
    if (shape === this.wanted) return;
    this.wanted = shape;
    if (this.stops.length) this.change();
  }

  private change() {
    // One at a time. Whatever was picked last is next.
    if (this.recast) return;
    const next = this.motif(this.wanted, 3);
    if (this.still || this.before < 0.93) {
      this.settle(next);
      this.refresh();
      return;
    }
    const { act } = this;
    const at = { x: 0, y: this.piece.position.y };
    const trip = new Trip({ rest: this.stops[3].form, ...at }, { rest: next.form, ...at }, []);
    Object.assign(act, { away: 0, up: 0, run: 0, cold: 0 });
    const turn = gsap
      .timeline({ paused: true })
      .to(act, { away: 1, duration: 0.55, ease: "power2.in" }, 0)
      .to(act, { up: 1, duration: 0.55, ease: "power3.in" }, 0.05)
      .to(act, { run: 1, duration: 1.5, ease: "sine.inOut" }, 0.42)
      .to(act, { cold: 1, duration: 0.7, ease: "power1.out" }, 1.8)
      .to(act, { up: 0, duration: 0.75, ease: "back.out(1.2)" }, 1.75)
      .to(act, { away: 0, duration: 0.95, ease: "none" }, 1.85);
    this.recast = { trip, next, turn };
  }

  /** Makes this the shape at the end of it all. */
  private settle(next: Stop) {
    const old = this.stops[3];
    this.stops[3] = next;
    this.trips[3].dispose();
    this.trips[3] = this.trip(this.stops[2].form, next.form, 3);
    this.show();
    old.form.dispose();
  }

  /** The ones that go along but have no place in this shape are too small to see. The rest stay up in the swirl. */
  private readonly rest: Perch = {
    place: (i, at, turn) => (i < this.along ? this.air.place(i, at, turn) * 0 : this.flock.swirl.place(i, at, turn)),
  };

  /** Between one shape and the next the diamonds hang in the air on either side of the gold. */
  private readonly air: Perch = {
    place: (i, at, turn) => {
      if (i >= this.along) return this.flock.swirl.place(i, at, turn);
      const { look } = this.s;
      const a = chance(i, 61) * TAU + this.time * 0.12 - look.y * 0.35;
      const far = 1.15 + 0.65 * chance(i, 71);
      // At the end there are more words, and buttons, so they stay closer in.
      at.set(look.x + Math.cos(a) * far * lerp(lerp(1.1, 0.8, this.ending), 0.72, this.tall), look.y + Math.sin(a) * far * lerp(0.82, 1, this.tall), 0.2 + 0.7 * chance(i, 72));
      turn.identity();
      return lerp(0.026, 0.05, chance(i, 73));
    },
  };

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    if (this.before > 0.93) return !this.recast && this.near(x, y, this.s.a.setFromMatrixPosition(this.piece.matrixWorld), 0.95);
    return this.before < 0.04 && this.near(x, y, this.flock.big.position, this.flock.big.scale.x);
  }

  /** The bar goes from margin to margin, however wide the page is. */
  private lay() {
    const { stage, tall } = this;
    const size = `${stage.width}x${stage.height}`;
    if (size === this.laid) return;
    this.laid = size;
    const half = (stage.width / 2 - gutter(stage.width)) / (stage.height / PAGE);
    this.trips[0]?.dispose();
    this.trips[0] = new Trip({ rest: new Bar(-half, half, LINE, lerp(0.036, 0.03, tall)), x: 0, y: 0 }, { rest: this.stops[0].form, x: 0, y: -NEXT }, this.letters);
  }

  protected draw(p: number, dt: number) {
    const { stage, flow, flock, piece, hanger, solid, s, pointer, tall, act } = this;
    const { camera, renderer } = stage;
    const t = (this.clock.value = this.still ? 0 : this.time);
    this.lay();
    if (this.recast && this.recast.turn.time(this.recast.turn.time() + dt).progress() >= 1) {
      this.recast.trip.dispose();
      this.recast = null;
      Object.assign(act, { away: 0, up: 0, run: 0, cold: 0 });
      if (this.stops[3].of !== this.wanted) this.change();
    }

    // Camera. It looks straight at the page the whole way, and goes down it.
    const opening = 1 - smooth(span(p, 0.04, 0.16));
    const high = this.still ? 3.05 : HEIGHT(p), wide = this.still ? 2.3 : WIDTH(p);
    const shown = smoother(span(p, 0.868, 0.93));
    s.look.set(0, -NEXT * (this.still ? 4 : DOWN(p)) + 0.24 * shown, 0);
    this.shoot(s.look, this.fit(high, wide));
    this.aside(1 - opening, 2.75);
    camera.updateMatrixWorld();
    flock.lie(s.a.set(lerp(0.34, 0.1, tall) * (PAGE / 2) * camera.aspect, (lerp(0.53, 0.5, tall) - 0.12 * this.low) * (PAGE / 2), 0), tall, pointer.y * 0.07, pointer.x * 0.08, t, this.low);

    // The finished one hangs on its chain, and swings round once as that takes the weight.
    const done = smooth(span(p, 0.9, 0.94));
    const free = (1 - act.away) * done;
    piece.rotation.set(0, 0, 0);
    piece.rotateY((Math.sin(t * 0.5) * 0.09 + pointer.x * 0.2 - this.whirl.left) * free + 0.5 * Math.sin(Math.PI * done) * (1 - done * 0.4));
    piece.rotateX(pointer.y * 0.08 * free);
    const { loop } = this.stops[3];
    hanger.visible = shown > 0;
    hanger.position.set(loop[0], loop[1] + 2.6 * (1 - shown) + 2.4 * act.up, 0);
    piece.updateMatrixWorld(true);

    this.run(p, t);
    this.gems(p, dt);
    if (solid.visible && flow.look.uShown.value === 0) flow.mesh.visible = flow.shade.visible = false;
    else {
      flow.mesh.visible = flow.shade.visible = true;
      flow.render(renderer, camera, stage.width, stage.height);
    }

    this.shadow.mesh.position.set(s.look.x + 0.06, s.look.y - 0.1, -0.3);
    this.shadow.render(renderer, stage.scene, [flow.mesh, flow.shade]);
  }

  /** The gold. */
  private run(p: number, t: number) {
    const { flow, act, solid, recast } = this;
    if (recast) {
      // Halfway through, the old shape is gone for good.
      if (recast.next !== this.stops[3] && act.run > 0.5) this.settle(recast.next);
      const liquid = act.run > 0 && act.cold < 1;
      this.solid.visible = !liquid;
      flow.look.uShown.value = liquid ? 1 : 0;
      if (liquid) flow.pour(recast.trip, act.run, act.cold, t);
      return;
    }
    let k = 0;
    while (k < 3 && p >= POURS[k + 1][0]) k++;
    const [from, to] = POURS[k];
    const finished = this.still || p > 0.9;
    solid.visible = finished;
    flow.look.uShown.value = finished ? 0 : 1;
    if (finished) return;
    // The last drops land, and the rings they make die down, a moment after the shape is full.
    flow.pour(this.trips[k], Math.max(0, (p - from) / (to - from)), smooth(span(p, to, to + 0.035)), t);
    if (k === 0) flow.drawn(smoother(span(this.time, 0.35, 1.6)));
  }

  /** The diamonds. */
  private gems(p: number, dt: number) {
    const { flock, stops, s, act, air } = this;
    const clear = (at: THREE.Vector3) => this.clear(at);
    const about = s.look;
    const last = stops[3].set;
    if (this.still) flock.fly(last, last, 1);
    else if (act.away > 0) flock.fly(air, last, 1 - act.away, { swing: 0.4, wide: 0.05, lift: 0.5, stagger: 0.5, about });
    else {
      let k = 0;
      while (k < 3 && p >= GOES[k][0]) k++;
      const [from, to] = LANDS[k];
      const [off, gone] = GOES[Math.max(0, k - 1)];
      if (k && p < gone) flock.fly(stops[k - 1].set, air, span(p, off, gone), { swing: 0.2, wide: 0.05, lift: 0.7, stagger: 0.4, about, clear });
      else if (k) flock.fly(air, stops[k].set, span(p, from, to), { swing: 0.5, wide: 0.05, lift: 0.7, stagger: 0.5, about, clear });
      else flock.fly(flock.swirl, stops[0].set, span(p, 0.1, to), { swing: 0.1, wide: 0, lift: 0.7, stagger: 0.55, about, clear });
    }
    flock.small.count = p > 0.3 || this.still ? this.along : flock.count;
    flock.light(studioTilt("wall"), 0);
    flock.recolor(this.metal, this.still ? 1 : 1 - Math.exp(-dt * 6));
    s.a.copy(flock.bed.position);
    flock.big.visible = p < 0.25 && !this.still;
    flock.hold(s.a, flock.face(this.time * 0.35 - this.whirl.left * (1 - clamp(p * 20)), s.q), flock.heart);
  }

  dispose() {
    this.recast?.turn.kill();
    this.recast?.trip.dispose();
    this.trips.forEach((trip) => trip.dispose());
    this.flow.dispose();
    this.flock.dispose();
    this.palette.dispose();
    this.stops.forEach(({ form }) => form.dispose());
    this.shadow.dispose();
    super.dispose();
  }
}
