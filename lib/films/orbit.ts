import * as THREE from "three";
import { nearLamp } from "@/lib/jewel/gem";
import { clamp, lerp, pulse, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { Palette, prongs, type Placement } from "@/lib/jewel/parts";
import { v } from "@/lib/jewel/pieces";
import { SoftShadow } from "@/lib/jewel/shadow";
import { studioTilt } from "@/lib/jewel/studio";
import { films } from ".";
import { ballOf, barOf, Drop } from "./drop";
import { haze } from "./foundry";
import { Glints, shine } from "./glints";
import { STEP } from "./pen";
import { BaseScene, chance, gutter, samplesHere } from "./scene";
import { Strand } from "./strand";
import { Flock, Setting, type Perch } from "./swirl";

/** At the top of the page the picture is this many units high. The line under the headline is a third of the way up. */
const PAGE = 3.7;
const LINE = -0.16 * PAGE;
/** Half the thickness of the gold in the ring, and of the thread on its way there. The ring is one unit from its middle all the way round. */
const WIRE = 0.034, THREAD = 0.023;

/** The word in one stroke, which comes in from the band on the left and goes back to it on the right. */
const NAME: [number, number][] = [
  [-0.42, 0.12], [-0.22, 0.15], [-0.06, 0.27], [0.06, 0.46], [0.2, 0.575], [0.38, 0.6], [0.56, 0.585], [0.7, 0.6], [0.785, 0.655], [0.76, 0.725], [0.67, 0.715], [0.56, 0.63], [0.48, 0.49], [0.43, 0.3], [0.37, 0.11], [0.27, -0.015],
  [0.155, -0.035], [0.12, 0.05], [0.2, 0.165], [0.35, 0.25], [0.52, 0.275], [0.7, 0.268], [0.86, 0.283], [0.9, 0.3], [0.85, 0.318], [0.75, 0.305], [0.655, 0.225], [0.63, 0.11], [0.685, 0.015], [0.775, 0.01], [0.86, 0.1], [0.915, 0.29],
  [0.905, 0.12], [0.935, 0.02], [1.0, 0.0], [1.075, 0.09], [1.135, 0.295], [1.125, 0.12], [1.13, 0.0], [1.165, 0.17], [1.245, 0.29], [1.33, 0.28], [1.35, 0.15], [1.365, 0.035], [1.43, 0.0], [1.51, 0.07],
  [1.575, 0.2], [1.645, 0.272], [1.71, 0.262], [1.685, 0.3], [1.61, 0.302], [1.54, 0.215], [1.53, 0.09], [1.595, 0.005], [1.7, 0.0], [1.81, 0.075], [1.89, 0.18], [1.935, 0.295],
  [1.92, 0.12], [1.955, 0.015], [2.03, 0.01], [2.11, 0.11], [2.165, 0.295], [2.15, 0.06], [2.105, -0.19], [2.015, -0.375], [1.91, -0.415], [1.86, -0.33], [1.925, -0.195], [2.065, -0.07], [2.245, 0.04], [2.43, 0.105], [2.6, 0.12],
];
/** How big the word is on the ring, and what part of it is in the middle, level with the band. */
const SCALE = 0.8, MIDDLE = 1.09, LEVEL = 0.12;
/** Points along the word are this close together. */
const FINE = 0.0085;
const around = (x: number) => (x - MIDDLE) * SCALE;
const above = (y: number) => (y - LEVEL) * SCALE;
/** The big diamond sits in the round of the a. */
const SEAT = { angle: around(0.768), high: above(0.157), r: 0.082 };

/** The way the line goes: round the back first, and then through the word. Angles are round the ring, from the front. */
function whole() {
  const word = new THREE.CatmullRomCurve3(NAME.map(([x, y]) => v(x, y, 0)), false, "centripetal");
  const from = around(NAME[NAME.length - 1][0]), to = around(NAME[0][0]) + TAU;
  const steps = Math.ceil((word.getLength() * SCALE) / FINE);
  const raw = Array.from({ length: steps + 1 }, (_, i) => word.getPointAt(i / steps));
  const band = Math.ceil((to - from) / STEP);
  const way: { angle: number; high: number }[] = [];
  for (let i = 0; i < band; i++) way.push({ angle: lerp(from, to, i / band), high: 0 });
  // Where it doubles back, it goes round a very tight bend, as wire does.
  for (let i = 0; i <= steps; i++) {
    let x = 0, y = 0, sum = 0;
    for (let k = -6; k <= 6; k++) {
      const q = raw[clamp(i + k, 0, steps)], by = Math.exp(-((k / 3.4) ** 2));
      [x, y, sum] = [x + q.x * by, y + q.y * by, sum + by];
    }
    way.push({ angle: around(x / sum) + TAU, high: above(y / sum) });
  }
  // The end of it lies over the beginning.
  for (let i = 1; i <= 8; i++) way.push({ angle: from + TAU + i * STEP, high: 0 });
  let far = 0;
  const points = way.map(({ angle, high }, i) => {
    if (i) far += Math.hypot(angle - way[i - 1].angle, high - way[i - 1].high);
    // Where it crosses itself, one part passes over the other.
    const out = 1 + 0.02 * Math.sin(far * 2.3) * smooth(span(i, band, band + 90)) * (1 - smooth(span(i, way.length - 100, way.length - 12)));
    return v(Math.sin(angle) * out, high, Math.cos(angle) * out);
  });
  // Whatever feeds the line can't keep up with every turn of the letters, so it goes round more smoothly.
  let calm = way.map(({ angle }) => angle);
  for (let pass = 0; pass < 2; pass++) {
    calm = calm.map((_, i) => {
      let sum = 0;
      for (let k = -60; k <= 60; k++) sum += calm[clamp(i + k, 0, calm.length - 1)];
      return sum / 121;
    });
  }
  return { points, way, calm, band };
}

/** The band is a little heavier round the back, and the end just covers the beginning. */
const heft = (far: number) => 1 + 0.3 * smooth(span(far, 0, 1.2)) * (1 - smooth(span(far, 2.6, 3.9))) + 0.03 * smooth(span(far, 6, 11));

const NIGHT = track([[0, 0], [0.035, 0], [0.1, 1], [0.81, 1], [0.89, 0], [1, 0]]);
const HEIGHT = track([[0, PAGE], [0.04, PAGE], [0.13, 3.45], [0.205, 1.5], [0.26, 1.28], [0.35, 1.36], [0.43, 2.7], [0.53, 2.6], [0.6, 1.85], [0.7, 1.9], [0.785, 2.75], [0.9, 3], [1, 3]]);
/** On a phone it is the width that counts. On a computer the words beside it need room, and at the end so does all that goes round it. */
const WIDTH = track([[0, 0], [0.04, 0], [0.12, 1.6], [0.205, 0.95], [0.26, 0.8], [0.35, 0.86], [0.43, 2.45], [0.53, 2.45], [0.6, 1.66], [0.69, 1.66], [0.76, 2.4], [1, 2.45]]);
const BESIDE = track([[0, 0], [0.53, 0], [0.6, 3.5], [0.7, 3.5], [0.785, 4.2], [0.9, 5], [1, 5]]);
/** How far down we look on the plane that everything goes round in. */
const TIP = track([[0, 0.36], [0.04, 0.36], [0.13, 0.3], [0.24, 0.26], [0.36, 0.34], [0.44, 0.56], [0.53, 0.52], [0.62, 0.3], [0.71, 0.3], [0.8, 0.42], [1, 0.42]]);
/** How far the two ends of the bar have come toward each other. */
const ROLL = track([[0.062, 0], [0.08, 0.05], [0.175, 0.88], [0.2, 1]]);
/** When the thread leaves the ball and gets to the ring, and how much of the ring is drawn. */
const LEAVES = 0.352, ARRIVES = 0.405;
const HEAD = track([[0.4, 0], [0.425, 0.03], [0.53, 0.32], [0.565, 0.37], [0.725, 1]]);
/** How far ahead of its end the thread leaves the ball. */
const AHEAD = 1.35;
/** Where the big diamond is on its way round. It keeps behind the word while that is written. */
const MOON = track([[0, 1.1], [0.2, 2.1], [0.35, 3.35], [0.5, 3.45], [0.78, 3.65], [1, 3.7]]);
/** Where the diamonds start and end, and how big they are. */
const INNER = track([[0, 0.5], [0.12, 0.62], [0.22, 0.4], [0.35, 0.4], [0.42, 1.26], [0.8, 1.26], [0.9, 1.22], [1, 1.22]]);
const OUTER = track([[0, 2.6], [0.12, 2.4], [0.22, 1.45], [0.35, 1.5], [0.42, 2.7], [0.8, 2.5], [0.9, 1.45], [1, 1.45]]);
const SIZE = track([[0, 0.06], [0.12, 0.05], [0.22, 0.03], [0.35, 0.03], [0.42, 0.046], [0.8, 0.046], [0.9, 0.036], [1, 0.036]]);

/**
 * The diamonds never leave: they settle into orbit in the dark. The bar under the headline rises into the middle of them, rolls
 * itself up into a ball of liquid gold, and is spun out into a ring that says Fancy.
 */
export class Orbit extends BaseScene {
  night = 0;
  protected readonly steps = films.orbit.steps;
  protected readonly further = 0.05;
  private readonly clock = { value: 0 };
  /** The plane that everything goes round in, and the ring lying in it. */
  private readonly holder = new THREE.Group();
  private readonly ring = new THREE.Group();
  private readonly drop = new Drop(this.clock);
  private readonly path = whole();
  private readonly line = new Strand(this.path.points, WIRE, this.clock, {
    sides: 14, reach: 0.3, roughness: 0.11, wet: 0.8, thick: heft,
  });
  /** The ball it all comes from is just as much gold as the ring is. */
  private readonly ball = Math.cbrt(0.75 * WIRE * WIRE * this.line.length);
  private readonly palette = new Palette("yellow", samplesHere());
  private readonly seat = prongs(this.palette, SEAT.r);
  private readonly flock = new Flock(samplesHere());
  /** The hot gold, as the diamonds see it. */
  private readonly lamp = { uLamp: { value: new THREE.Vector4(0, 0, 0, 0.1) }, uGlow: { value: new THREE.Color(0, 0, 0) } };
  private readonly glints = new Glints(this.flock.small, this.clock);
  private readonly moonshine = shine();
  private readonly warmth = [haze(), haze()];
  private readonly shadow = new SoftShadow({ width: 5, height: 5, range: 1.7, blur: 0.3, opacity: 0.4, resolution: 768 });
  private readonly set: Setting;
  /** How far round the diamonds have gone, and how many of the spare ones are still there. */
  private turned = 0;
  private dusk = 1;
  private readonly s = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), look: new THREE.Vector3(),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(), m: new THREE.Matrix4(), turn: new THREE.Euler(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, holder, ring, drop, line, seat, flock, shadow } = this;
    stage.light("floor");
    seat.position.set(Math.sin(SEAT.angle), SEAT.high, Math.cos(SEAT.angle));
    seat.rotation.y = SEAT.angle;
    ring.add(line.mesh, line.halo!, seat);
    // The shadow falls straight down.
    shadow.mesh.rotation.x = -Math.PI / 2;
    shadow.mesh.position.y = -0.72;
    holder.add(ring, shadow.mesh);
    this.set = new Setting(this.spots(), ring, this.orbit, flock.count, (i) => chance(i, 72) * TAU);
    for (const { material } of [flock.small, flock.big]) nearLamp(material, this.lamp);
    this.moonshine.material.depthTest = true;
    stage.scene.add(holder, drop.mesh, flock.small, flock.big, this.glints.points, this.moonshine, ...this.warmth);
    this.metals = [drop.mesh.material, line.mesh.material, this.palette.metal];
    this.done();
  }

  /** A row of diamonds along the word, facing out. Where the line goes over itself they go once. */
  private spots() {
    const { way, points, band } = this.path;
    const spots: Placement[] = [], there: { angle: number; high: number }[] = [];
    const size = 0.0265;
    const from = around(0.03) + TAU, to = around(2.36) + TAU;
    // Worked out backward, so that where two strokes run side by side it is the outer one that has them.
    for (let i = way.length - 1; i >= band; i--) {
      const { angle, high } = way[i];
      if (angle < from || angle > to) continue;
      if (there.some((o) => Math.hypot(o.angle - angle, o.high - high) < size * 2.02)) continue;
      if (Math.hypot(angle - TAU - SEAT.angle, high - SEAT.high) < SEAT.r + size * 0.7) continue;
      there.push({ angle, high });
      const facing = v(Math.sin(angle), 0, Math.cos(angle));
      spots.push({ position: points[i].clone().addScaledVector(facing, WIRE * 0.74 + size * 0.2), facing, size, roll: spots.length * 0.7 });
    }
    return spots;
  }

  /** Round and round, the ones further in going faster. A few are a long way off, and are stars. */
  private readonly orbit: Perch = {
    place: (i, at, turn) => {
      turn.identity();
      const { from, to, size } = this.disc;
      if (i % 6 === 0) {
        at.set((chance(i, 81) - 0.5) * 12, (chance(i, 82) - 0.5) * 7.4, -5 - 3 * chance(i, 83));
        return lerp(0.014, 0.045, Math.pow(chance(i, 84), 2)) * this.dusk;
      }
      const k = Math.pow(chance(i, 71), 0.8);
      const a = chance(i, 72) * TAU + this.turned / (0.45 + k);
      const far = lerp(from, to, k);
      at.set(Math.sin(a) * far, (chance(i, 73) - 0.5) * 0.1 * far, Math.cos(a) * far).applyMatrix4(this.holder.matrixWorld);
      const kept = chance(i, 85) < 0.3 ? 1 : this.dusk;
      return lerp(0.3, 1, Math.pow(chance(i, 5), 2.2)) * size * kept;
    },
  };
  private readonly disc = { from: 0.5, to: 2.4, size: 0.05 };

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    if (this.before > 0.9) return this.near(x, y, this.s.a.setFromMatrixPosition(this.ring.matrixWorld), 1.05);
    return this.before < 0.04 && this.near(x, y, this.flock.big.position, this.flock.big.scale.x);
  }

  protected draw(p: number, dt: number) {
    const { stage, holder, ring, line, flock, s, pointer, tall, palette, disc } = this;
    const { scene, camera } = stage;
    const t = (this.clock.value = this.still ? 0 : this.time);
    const dark = (this.night = this.still ? 0 : NIGHT(p));
    const moon = smooth(span(p, 0.72, 0.8));
    scene.environmentIntensity = lerp(1, lerp(0.4, 0.62, moon), dark);

    const opening = 1 - smoother(span(p, 0.04, 0.125));
    const loose = 1 - opening;
    holder.rotation.set((this.still ? 0.42 : TIP(p)) + pointer.y * 0.06 * loose, pointer.x * 0.1 * loose, 0);
    // Once it is finished it goes round once to show the whole of itself, and comes back to the name.
    const done = this.still ? 1 : smooth(span(p, 0.9, 0.945));
    ring.rotation.y = -TAU * smoother(span(p, 0.855, 0.915)) + (Math.sin(t * 0.4) * 0.12 + pointer.x * 0.16) * done - this.whirl.left * done;
    holder.updateMatrixWorld(true);

    // Camera. It goes in close to the ball, back for the ring, and in again for the word.
    const head = this.still ? line.length : HEAD(p) * line.length;
    const pen = this.pen(head);
    const follow = this.still ? 0 : pulse(p, 0.53, 0.59, 0.715, 0.785);
    const rest = this.still ? 1 : smooth(span(p, 0.71, 0.8));
    s.look.set(Math.sin(pen.calm) * follow * lerp(0.14, 0.56, tall), 0, 0.72 * follow).applyMatrix4(holder.matrixWorld);
    s.look.y -= 0.17 * rest;
    this.shoot(s.look, this.fit(this.still ? 2.75 : HEIGHT(p), this.still ? 3.1 : lerp(BESIDE(p) * (1 + 0.2 * this.low), WIDTH(p), tall)));
    this.aside(smoother(span(p, 0.085, 0.19)), 1.75);
    camera.updateMatrixWorld();

    this.gold(p, t, head, pen);

    // The diamonds.
    Object.assign(disc, { from: INNER(p), to: OUTER(p) * lerp(1, 0.86, tall), size: SIZE(p) });
    this.turned = t * 0.07 + p * 8.5;
    this.dusk = this.still ? 0 : 1 - smooth(span(p, 0.8, 0.885));
    flock.lie(s.a.set(lerp(0.34, 0.1, tall) * (PAGE / 2) * camera.aspect, (lerp(0.53, 0.5, tall) - 0.12 * this.low) * (PAGE / 2), 0), tall, pointer.y * 0.07, pointer.x * 0.08, t, this.low);
    const clear = (at: THREE.Vector3) => this.clear(at);
    const land = this.still ? 1 : span(p, 0.752, 0.868);
    s.b.setFromMatrixPosition(holder.matrixWorld);
    if (land > 0) flock.fly(this.orbit, this.set, land, { swing: 0.3, wide: 0, lift: 0.25, stagger: 0.6, about: s.b, clear });
    else flock.fly(flock.swirl, this.orbit, span(p, 0.028, 0.15), { swing: 0.5, wide: 0, lift: 0.5, stagger: 0.35, about: s.b, clear });
    flock.light(studioTilt("wall"), dark * lerp(1, 0.5, moon));
    flock.recolor(this.metal, this.still ? 1 : 1 - Math.exp(-dt * 6));
    const pixels = stage.renderer.getPixelRatio() * Math.min(1, stage.height / 760);
    this.glints.show(dark * smooth(span(p, 0.045, 0.1)) * lerp(0.9, 0.55, moon), pixels, lerp(0.8, 0.6, follow));
    this.moon(p, t, dark);

    const ready = this.still ? 1 : smooth(span(p, 0.742, 0.775));
    this.seat.visible = ready > 0;
    this.seat.scale.setScalar(Math.max(1e-4, ready));
    palette.glow.value = 0;

    this.shadow.opacity = 0.42 * (this.still ? 1 : smooth(span(p, 0.8, 0.9)));
    this.shadow.mesh.visible = this.still || p > 0.8;
    if (this.shadow.mesh.visible) this.shadow.render(stage.renderer, scene, [this.drop.mesh, line.halo!, this.glints.points, this.moonshine, ...this.warmth]);
  }

  /** Where the end of the line is, and the angle that what feeds it has got to. */
  private pen(head: number) {
    const { path, line } = this;
    const i = line.index(head), k = Math.min(i + 1, line.far.length - 1);
    const f = k > i ? clamp((head - line.far[i]) / (line.far[k] - line.far[i])) : 0;
    return { angle: lerp(path.way[i].angle, path.way[k].angle, f), high: lerp(path.way[i].high, path.way[k].high, f), calm: lerp(path.calm[i], path.calm[k], f) };
  }

  /** A place on the line, or where it would be if it went on round the ring. */
  private ahead(far: number, to: THREE.Vector3) {
    const { line, path } = this, more = far - line.length;
    if (more <= 0) return line.at(far, to);
    const a = path.way[path.way.length - 1].angle + more;
    return to.set(Math.sin(a), 0, Math.cos(a));
  }

  /** All of the gold: the bar, the ball, the thread and the ring. */
  private gold(p: number, t: number, head: number, pen: { angle: number; high: number; calm: number }) {
    const { stage, drop, holder, line, disc, s, warmth, tall } = this;
    const { mesh, look } = drop;
    look.uMiddle.value.setFromMatrixPosition(holder.matrixWorld);
    look.uUp.value.set(0, 1, 0).transformDirection(holder.matrixWorld);
    look.uAcross.value.set(1, 0, 0).transformDirection(holder.matrixWorld);
    look.uDisc.value.set(disc.from, disc.to, this.turned);
    const off = span(p, 0.722, 0.75);
    mesh.visible = !this.still && off < 1;
    line.show(0, this.still ? line.length : p < ARRIVES ? 0 : Math.max(0.001, head));
    line.look.uFresh.value = this.still ? 0 : 1 - smooth(span(p, 0.735, 0.8));
    line.look.uCool.value = 1.5;
    let big = 0;
    if (mesh.visible && p < LEAVES) {
      // From margin to margin, however wide the page is. As the page opens it is drawn along under the words.
      const half = (stage.width / 2 - gutter(stage.width)) / (stage.height / PAGE), thick = lerp(0.036, 0.03, tall);
      const drawn = Math.max(0.02, smoother(span(this.time, 0.35, 1.6)));
      const gone = ROLL(p);
      const rise = smoother(span(p, 0.036, 0.12));
      mesh.position.set(-half * (1 - drawn), LINE * (1 - rise), 0);
      // It turns as it rises, and leans up out of the way of the diamonds.
      mesh.quaternion.copy(holder.quaternion).slerp(IDENTITY, 1 - rise);
      mesh.quaternion.multiply(s.q.setFromEuler(s.turn.set(0, -0.62 * smooth(span(p, 0.05, 0.19)), 0.24 * smooth(span(p, 0.045, 0.1)))));
      // Two balls running into each other don't stop all at once.
      const ring = pulse(p, 0.192, 0.207, 0.22, 0.315);
      const stretch = 1 + ring * 0.17 * Math.sin(t * 5.5) + 0.012 * Math.sin(t * 2.1) * pulse(p, 0.1, 0.18, 0.32, 0.35);
      big = drop.bar(half * drawn, thick, gone, lerp(barOf(half * drawn, thick), ballOf(this.ball), smooth(gone)), {
        stretch, heat: smooth(span(p, 0.044, 0.078)), spread: lerp(0.06, 0.42, smooth(span(p, 0.05, 0.13))),
      });
      look.uLoose.value = lerp(0.13, 0.25, ring);
    } else if (mesh.visible) {
      mesh.position.set(0, 0, 0);
      mesh.quaternion.copy(holder.quaternion);
      big = this.ball * Math.cbrt(Math.max(0.0001, 1 - (head / line.length) * 0.9966));
      drop.spin({
        ball: big, thick: THREAD, feeds: WIRE * heft(head) * 1.24, laid: p < ARRIVES ? 0 : head, line: (ahead, to) => this.ahead(head + ahead, to),
        from: pen.calm + AHEAD, to: pen.angle, high: pen.high, out: smoother(span(p, LEAVES, ARRIVES)), off: smooth(off), time: t,
      });
      look.uLoose.value = 0.13;
    }
    // The air round the ball is warm, and round the end of the line.
    const dark = this.night;
    warmth[0].position.copy(mesh.position);
    warmth[0].scale.setScalar(0.4 + big * 4.6);
    warmth[0].material.uniforms.uPower.value = mesh.visible ? dark * 0.75 * smooth(span(p, 0.1, 0.2)) * smooth(span(big, 0.03, 0.12)) : 0;
    s.a.set(Math.sin(pen.angle), pen.high, Math.cos(pen.angle)).applyMatrix4(holder.matrixWorld);
    warmth[1].position.copy(s.a);
    warmth[1].scale.setScalar(0.55);
    warmth[1].material.uniforms.uPower.value = this.still ? 0 : dark * pulse(p, ARRIVES, ARRIVES + 0.015, 0.735, 0.76) * (0.92 + 0.08 * Math.sin(t * 9));
    this.lamp.uLamp.value.set(mesh.position.x, mesh.position.y, mesh.position.z, Math.max(0.03, big));
    this.lamp.uGlow.value.set("#ffb347").multiplyScalar(mesh.visible ? 1.5 * smooth(span(p, 0.09, 0.2)) * smooth(span(big, 0.03, 0.12)) : 0);
    for (const glow of warmth) glow.visible = glow.material.uniforms.uPower.value > 0.002;
  }

  /** The big diamond makes room for the gold and goes round with the others, the brightest of them. It is the last to come in. */
  private moon(p: number, t: number, dark: number) {
    const { flock, moonshine, holder, ring, disc, s } = this;
    const leave = smoother(span(p, 0.028, 0.13)), land = this.still ? 1 : smoother(span(p, 0.8, 0.872));
    const a = MOON(p) + 0.12 * Math.sin(t * 0.21), far = lerp(disc.from, disc.to, 0.42);
    s.b.set(Math.sin(a) * far, 0.06 * far, Math.cos(a) * far).applyMatrix4(holder.matrixWorld);
    s.a.copy(flock.bed.position).lerp(s.b, leave);
    s.a.z += Math.sin(Math.PI * leave) * 0.3;
    let size = lerp(flock.heart, lerp(0.062, 0.1, smooth(span(p, 0.36, 0.43))), leave);
    flock.face(t * 0.35 - this.whirl.left * (1 - leave) + leave * 5 + p * 30, s.q);
    if (land > 0) {
      const out = 1 + SEAT.r * 0.35;
      s.b.set(Math.sin(SEAT.angle) * out, SEAT.high, Math.cos(SEAT.angle) * out).applyMatrix4(ring.matrixWorld);
      s.a.lerp(s.b, land);
      s.a.z += Math.sin(Math.PI * land) * 0.35;
      size = lerp(size, SEAT.r, land);
      s.b.set(Math.sin(SEAT.angle), 0, Math.cos(SEAT.angle)).transformDirection(ring.matrixWorld);
      s.q.slerp(s.r.setFromUnitVectors(UP, s.b), smooth(span(land, 0.3, 1)));
    }
    flock.hold(s.a, s.q, size);
    moonshine.visible = dark > 0.01 && !this.still;
    moonshine.position.copy(s.a).setZ(s.a.z + size * 1.3);
    moonshine.scale.setScalar(lerp(0.36, 0.7, smooth(span(p, 0.36, 0.43))) * (0.94 + 0.06 * Math.sin(t * 1.7)));
    moonshine.material.uniforms.uPower.value = dark * leave * (1 - 0.6 * land);
  }

  dispose() {
    this.drop.dispose();
    this.flock.dispose();
    this.palette.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}

const IDENTITY = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
