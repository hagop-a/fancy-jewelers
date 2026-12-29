import * as THREE from "three";
import type { Cut } from "@/lib/jewel/cuts";
import { clamp, lerp, pulse, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { FINISHED } from "@/lib/jewel/ring";
import { SoftShadow } from "@/lib/jewel/shadow";
import { blendMetal, createMetal, studioTilt } from "@/lib/jewel/studio";
import { films } from ".";
import { around, butterfly, name, necklace, type Design } from "./designs";
import { Flower, FOOT, PETALS } from "./flower";
import { BOWL, Foundry, WALL } from "./foundry";
import { heirlooms, links, LOOP, THIN } from "./heirlooms";
import { Melt } from "./melt";
import type { Shown } from "./reveal";
import { BaseScene, chance, samplesHere, type Gap } from "./scene";
import { SetRing } from "./set-ring";
import { Flock, Setting, type Perch } from "./swirl";
import { glide, glides, shape, Thread, Trip } from "./thread";
import { Tumble } from "./tumble";

/** At the top of the page the picture is this many units high, and the middle of the page is this far over the bowl. */
const PAGE = 3.7;
const DROP = 3.7;

/** How far apart the links of the chain are, and where along it is broken. */
const PITCH = 0.056;
const BROKEN = 0.46;

/** How far the fall has got, in seconds. The part between the words and the bowl is slowed, so that we get there first. */
const FALL = track([[0.042, 0], [0.074, 0.62], [0.118, 1.2], [0.176, 2.55], [0.19, 3.4]]);
/** When the torch starts on it, and when the last of it has melted. */
const TORCH = [0.19, 0.3] as const;

/** When the gold leaves for each design, and when the last of it has got there: the necklace, the flower, the name, the butterfly, the ring. */
const MOVES = [[0.296, 0.396], [0.452, 0.53], [0.632, 0.71], [0.754, 0.832], [0.868, 0.92]] as const;
const [NECKLACE, FLOWER, NAME, BUTTERFLY, RING] = [0, 1, 2, 3, 4];
/** How much sooner than the gold the diamonds may leave, as a share of the move. They come off the petals before those close. */
const EARLY = [0, 0.12, 0.44, 0.12, 0.16];
/** A time during one of the moves, by how far that has got. It can be before it or after it, too. */
const during = (k: number, f: number) => lerp(MOVES[k][0], MOVES[k][1], f);

const NIGHT = track([[0, 0], [0.062, 0], [0.142, 1], [during(NECKLACE, 0.12), 1], [during(NECKLACE, 0.88), 0], [1, 0]]);
/** When the lights let go of the bowl, and start to swing round to the front of what comes out of it. */
const SWING = 0.314;
/** How far down into the bowl we look. */
const TIP = track([[0, 0], [0.06, 0], [0.128, 0.92], [0.2, 1.06], [0.3, 1.06], [0.39, 0.7]]);
/** How much of the bowl is in shot, for a bowl of the ordinary size: from top to bottom, and across on a phone and on a computer. */
const BOWL_HEIGHT = track([[0.1, 3.1], [0.17, 2.7], [0.215, 2.15], [0.3, 2.15]]);
const BOWL_WIDTH = track([[0.1, 2.45], [0.17, 2.3], [0.215, 2.05], [0.3, 2.05]]);
const BOWL_BESIDE = track([[0.1, 4], [0.215, 3.75], [0.3, 3.75]]);

/**
 * How much is in shot from top to bottom, and how wide it has to be for the piece alone, and with the words beside it. It draws back a
 * little while the gold swings from one to the next.
 */
const HEIGHT = track([[0.3, 3.4], [during(FLOWER, 0.1), 3.4], [during(FLOWER, 1), 3.2], [during(FLOWER, 1.6), 3.45], [during(NAME, 0.4), 3.5], [during(NAME, 1), 3.1], [during(BUTTERFLY, 0.45), 3.4], [during(BUTTERFLY, 1), 3.3], [during(RING, 1), 3.4]]);
const WIDTH = track([[0.3, 2.9], [during(FLOWER, 0.1), 2.9], [during(FLOWER, 1), 2.6], [during(FLOWER, 1.6), 2.75], [during(NAME, 0.4), 3.45], [during(NAME, 1), 2.95], [during(BUTTERFLY, 0.45), 3.15], [during(BUTTERFLY, 1), 2.5], [during(RING, 1), 2.75]]);
const BESIDE = track([[0.3, 4.6], [during(NECKLACE, 1), 5.1], [during(FLOWER, 0.1), 5.1], [during(FLOWER, 1), 4.4], [during(NAME, 0.4), 5.4], [during(NAME, 1), 5.1], [during(BUTTERFLY, 1), 4.8], [during(RING, 1), 4.4]]);

/** How far each piece hangs below the middle. On a short phone that still has to end above the words. */
const DEEP = track([[0.3, 1.36], [during(FLOWER, 0.1), 1.36], [during(FLOWER, 1), 1.12], [1, 1]]);

const UP = new THREE.Vector3(0, 1, 0);
const ACROSS = new THREE.Vector3(1, 0, 0);

/** A turn that something has been given, and how fast it is going. */
type Spin = { left: number; speed: number };
/** A wave in the chain: where it started, which side of the break that is on, how long ago, and how big it was. */
type Wave = { at: number; half: number; age: number; size: number };

/**
 * Old gold floats over the headline. The words part, it falls between them into a bowl and is melted, and from there one thread of it
 * runs from one design into the next, with the diamonds following it from seat to seat.
 */
export class Dream extends BaseScene {
  night = 0;
  /** Where the page the words are on has got to, as CSS. */
  sheet: string | null = null;
  protected readonly steps = films.dream.steps;
  protected readonly further = 0.05;
  protected readonly leave = films.dream.leave!;
  /** The bowl and everything that happens round it, which is tipped toward us. The designs are above it, in the middle of the world. */
  private readonly holder = new THREE.Group();
  private readonly foundry = new Foundry(this.holder, this.stage.scene);
  private readonly gold = createMetal("yellow", { roughness: 0.16 });
  private readonly melt = new Melt(this.foundry.clock);

  private readonly old = heirlooms(this.gold);
  private readonly spins: Spin[] = this.old.map(() => ({ left: 0, speed: 0 }));
  private readonly chain = links(260, this.gold);
  private readonly waves: Wave[] = [];
  private hinted = false;
  /** How many links there are, and the last of them before the break. */
  private count = 0;
  private broken = 0;
  /** Where every link is just now. */
  private places = new Float32Array(0);
  private gap: Gap = { x: 0, half: 1, top: 0, bottom: 1 };
  private tumble: Tumble | null = null;
  private planned = "";
  /** The middle of the page, from the middle of the bowl. */
  private readonly page = new THREE.Vector3(0, DROP, 0);
  /** How big the bowl is, and how big the old pieces are. */
  private grow = 1.15;
  private small = 1;

  private readonly thread = new Thread(this.foundry.clock);
  /** Where it comes up out of the pool, and the way from there to each design in turn. */
  private readonly spring = new THREE.Object3D();
  private readonly trips: Trip[];
  private readonly drawn: Record<number, Design> = {};
  private readonly flower = new Flower();
  private readonly bloom = new THREE.Group();
  private readonly ring: SetRing;
  /** How far round its band has come. */
  private readonly forged: Shown = { value: 0 };
  private readonly finger = new THREE.Group();

  private readonly flock: Flock;
  private readonly seats: Setting[] = [];
  /** When each small diamond sets off and lands on every move, as shares of it. */
  private readonly times: Float32Array[] = [];
  private seatsFor: Cut | null = null;
  /** The way each small diamond goes when it leaves, and how far off is out of sight. */
  private readonly ways: Float32Array;
  private outside = 5;
  private readonly shadow: SoftShadow;

  private readonly s = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), look: new THREE.Vector3(), one: new THREE.Vector3(),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(), qa: new THREE.Quaternion(), qb: new THREE.Quaternion(), e: new THREE.Euler(), m: new THREE.Matrix4(), n: new THREE.Matrix4(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, holder, foundry, flower, bloom, finger } = this;
    const samples = samplesHere();
    stage.light("floor");

    holder.position.y = -DROP;
    this.melt.soften(this.gold);
    this.melt.bake(foundry.clay);
    holder.add(...this.old.map(({ object }) => object), this.chain, this.melt.mesh, this.spring);

    // What it all becomes.
    this.drawn[NECKLACE] = necklace(samples);
    this.drawn[NAME] = name(samples);
    this.drawn[BUTTERFLY] = butterfly(samples);
    this.ring = new SetRing({ samples, still, round: this.forged });
    finger.add(this.ring.group);
    bloom.add(flower.group);
    flower.gems.visible = flower.stalk.visible = flower.heart.gem.visible = false;
    flower.heart.group.position.y = 0.08;
    const { necklace: a, name: b, butterfly: c } = { necklace: this.drawn[NECKLACE], name: this.drawn[NAME], butterfly: this.drawn[BUTTERFLY] };
    const pool = shape([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.002, 0)], 0.052, this.spring);
    const stem = shape(around, 0.05, bloom), band = shape(around, 0.036, finger);
    this.trips = [
      // Up out of the bowl in a loose spiral. Its other end stays in the pool until the front of it is well on its way.
      new Trip(pool, a.line, {
        out: 1.5, into: 1.5, toward: 0.2, lead: (move) => glide(move, 0.3), trail: glides(0.42, 1, 0.3),
        sway: (at, u) => {
          // Wider and wider as it climbs, then in again.
          const way = smooth(span(u, 0.04, 0.42)) * (1 - smooth(span(u, 0.66, 1)));
          const round = u * TAU * 2.5 + 0.5;
          at.x += way * 0.42 * Math.sin(round);
          // Further up it goes behind the necklace.
          at.z += way * 0.42 * Math.cos(round) - 0.9 * Math.sin(u * Math.PI) * smooth(span(u, 0.35, 0.75));
        },
      }),
      new Trip(a.line, stem, { out: 1.2, into: 1.5, toward: 0.4 }),
      new Trip(stem, b.line, { out: 2.3, into: 1.4, toward: 0.3, round: new THREE.Vector3(-0.55, 0, 0) }),
      new Trip(b.line, c.line, { out: 0.3, into: 0.5, toward: 0, via: [[1.53, 0.24, 0.2], [1.56, -0.12, 0.36], [1.22, -0.44, 0.5], [0.6, -0.5, 0.5], [0.12, -0.2, 0.32]].map(([x, y, z]) => new THREE.Vector3(x, y, z)) }),
      // Out of the last curl in a spiral that opens until it is the ring.
      new Trip(c.line, band, {
        out: 0.4, into: 0.5, toward: 0,
        via: [[-0.5, -0.62, 0.3], [-0.3, -1.12, 0.45], [0.42, -1.18, 0.5], [0.98, -0.62, 0.5], [0.98, 0.14, 0.42], [0.62, 0.6, 0.3]].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      }),
    ];
    // The ones that stand up are lit from above, as they would be on a table. The others face us, and so do their lights.
    for (const metal of [...flower.metals, ...this.ring.model.metals]) metal.envMap = stage.studio("floor");

    this.metals = [this.gold, this.melt.mesh.material, this.thread.mesh.material, ...flower.metals, ...[a, b, c].flatMap(({ palette }) => [palette.metal, palette.links])];
    this.settings = flower.settings;

    this.flock = new Flock(samples);
    this.ways = Float32Array.from({ length: this.flock.count }, (_, i) => chance(i, 50) * TAU);
    this.shadow = new SoftShadow({ width: 11, height: 8, range: 3.2, blur: 0.42, opacity: 0.4, resolution: 768 });
    stage.scene.add(holder, this.thread.mesh, bloom, finger, a.holder, b.holder, c.holder, this.flock.small, this.shadow.mesh);
    this.seat();
    this.done();
  }

  /**
   * Gives out the places in every piece. The diamonds that were in the one before come first, in the same order along the gold, so they
   * follow it across. Then it works out when each of them has to leave, and when it can land.
   */
  private seat() {
    const { drawn, flower, bloom, trips } = this;
    // Open, or its places would all be in the bud.
    flower.bendStem(0, 0, 1);
    for (const part of flower.petals) flower.shape(part, 0.9);
    for (const leaf of flower.leaves) flower.placeLeaf(leaf, 1, 1);
    this.pose(MOVES[FLOWER][1], 0);
    for (const { holder } of Object.values(drawn)) holder.updateMatrixWorld(true);
    bloom.updateMatrixWorld(true);
    this.finger.updateMatrixWorld(true);
    for (const trip of trips) trip.update();
    // From the heart of the flower outward.
    const petals = flower.spots.map(() => 1);
    flower.petals.forEach(({ gems }, i) => gems.forEach(({ index, t }) => (petals[index] = (i / PETALS) * 0.75 + t * 0.15)));
    const pieces = [
      { spots: drawn[NECKLACE].spots, late: drawn[NECKLACE].late, piece: drawn[NECKLACE].holder },
      { spots: flower.spots, late: petals, piece: bloom },
      { spots: drawn[NAME].spots, late: drawn[NAME].late, piece: drawn[NAME].holder },
      { spots: drawn[BUTTERFLY].spots, late: drawn[BUTTERFLY].late, piece: drawn[BUTTERFLY].holder },
    ];
    pieces.forEach(({ spots, late, piece }, k) => {
      const { slots, order } = this.give(late, this.order);
      this.seats[k] = new Setting(spots, piece, this.spare, slots.length, slots);
      this.seats[k].live = k === FLOWER;
      this.pace(k, late, k ? pieces[k - 1].late : []);
      this.order = order;
    });
    this.lastLate = drawn[BUTTERFLY].late;
    this.seatRing();
  }
  /** Which diamonds are in the piece before, from one end of its gold to the other. */
  private order: number[] = [];
  private lastLate: readonly number[] = [];

  /** The ring's places change with its cut. */
  private seatRing() {
    const { model } = this.ring;
    if (this.seatsFor === model.cut) return;
    this.seatsFor = model.cut;
    const late = model.seats.map(({ position: { x, y } }) => (1 - Math.atan2(x, y) / Math.PI) / 2);
    const { slots } = this.give(late, this.order);
    this.seats[RING] = new Setting(model.seats.map((seat, i) => ({ ...seat, roll: i * 0.7 })), model.group, this.spare, slots.length, slots);
    this.pace(RING, late, this.lastLate);
  }

  /** Says which place each diamond gets. `late` is how far along the gold each place is, and `before` who is in the piece before. */
  private give(late: readonly number[], before: readonly number[]) {
    const slots = new Int16Array(this.flock.count).fill(-1);
    const places = late.map((_, j) => j).sort((a, b) => late[a] - late[b]);
    const held = new Set(before);
    let next = 0;
    const loose = () => {
      while (held.has(next)) next++;
      return next++;
    };
    const share = before.length / places.length;
    const order = places.map((_, n) => {
      if (share >= 1) return before[Math.floor((n + 0.5) * share)];
      const [a, b] = [Math.floor(n * share), Math.floor((n + 1) * share)];
      return a === b ? loose() : before[a];
    });
    order.forEach((i, n) => {
      if (i < slots.length) slots[i] = places[n];
    });
    return { slots, order: order.filter((i) => i < slots.length) };
  }

  /** Works out the times for one move: off just before the back of the gold gets to it, and down just after the front has been by. */
  private pace(k: number, late: readonly number[], was: readonly number[]) {
    const { trips, seats } = this;
    const trip = trips[k];
    this.times[k] = Float32Array.from({ length: this.flock.count * 2 }, () => 0);
    for (let i = 0; i < this.flock.count; i++) {
      const from = k ? seats[k - 1].slot(i) : -1, to = seats[k].slot(i);
      const some = chance(i, 9);
      let off = from < 0 ? NaN : k - 1 === FLOWER ? lerp(-EARLY[k], -0.05, some) : trip.leaves(was[from]) - 0.02 - 0.09 * some;
      let on = to < 0 ? NaN : k === FLOWER ? lerp(1.02, 1.42, late[to]) + 0.08 * some : k === RING ? lerp(1.26, 1.8, late[to]) + 0.12 * some : trip.reaches(late[to]) + 0.05 + 0.08 * some;
      const flight = lerp(0.42, 0.62, chance(i, 19));
      if (Number.isNaN(on)) on = (Number.isNaN(off) ? some * 0.4 : off) + flight;
      if (Number.isNaN(off)) off = on - flight;
      this.times[k][i * 2] = Math.max(-EARLY[k], Math.min(off, on - 0.34));
      this.times[k][i * 2 + 1] = on;
    }
  }

  setCut(cut: Cut) {
    super.setCut(cut);
    this.ring.setCut(cut);
  }

  opening(gap: Gap) {
    if (JSON.stringify(gap) === JSON.stringify(this.gap)) return;
    this.gap = gap;
    this.tumble = null;
  }

  async warm() {
    if (!this.still) this.plan();
    await super.warm();
  }

  /** Works out the whole fall for a page this shape, with the gap where it is. */
  private plan() {
    const { stage, tall, gap, old, page } = this;
    const { width, height } = stage;
    const shaped = `${width}x${height}`;
    if (this.tumble && shaped === this.planned) return this.tumble;
    this.planned = shaped;
    const unit = height / PAGE;
    this.small = lerp(1, 0.86, tall) * (1 - 0.3 * this.low);
    this.grow = lerp(1.18, 1.08, tall);
    page.set((width / 2 - gap.x) / unit, DROP, 0);
    this.count = clamp(Math.round((1.88 * (width / 2 / unit) * 1.05) / PITCH), 30, 260);
    this.broken = Math.round(this.count * BROKEN);
    this.places = new Float32Array(this.count * 3);
    const at = Array.from({ length: this.count }, (_, i) => this.wait(i, 0, new THREE.Vector3()));
    const tumble = (this.tumble = new Tumble({
      chains: [at.slice(0, this.broken), at.slice(this.broken)],
      link: 0.034,
      bodies: old.map((piece, i) => ({
        balls: piece.balls, ball: piece.ball, scale: this.small, at: this.hover(i, 0, new THREE.Vector3()), turn: new THREE.Quaternion().setFromEuler(this.s.e.set(...piece.turn)),
      })),
      gap: { half: gap.half / unit, top: DROP + (height / 2 - gap.top) / unit, bottom: DROP + (height / 2 - gap.bottom) / unit },
      bowl: BOWL * this.grow, wall: WALL * this.grow,
    }));
    // How it all lies in the end is known already, so it is measured now, and not while the page is being scrolled.
    this.lay(tumble.length, 0, 1);
    const into = new THREE.Matrix4().makeScale(1 / this.grow, 1 / this.grow, 1 / this.grow);
    for (const { object } of old) object.updateMatrix();
    this.melt.take(this.chain, LOOP, THIN, into, old);
    return tumble;
  }

  /** Where a link waits above the headline: in two slow waves, with a gap where it broke. */
  private wait(i: number, t: number, to: THREE.Vector3) {
    const { stage, tall, page } = this;
    const f = i / (this.count - 1);
    const half = PAGE / 2;
    const x = lerp(-0.94, 0.94, f) + (i < this.broken ? -0.02 : 0.02);
    const y = lerp(0.2, 0.18, tall) + 0.07 * Math.sin(f * 9.2 + 0.6 + t * 0.35) + 0.035 * Math.sin(f * 21 - t * 0.5);
    return to.set(page.x + x * half * stage.camera.aspect, page.y + y * half, 0.1);
  }

  /** Where one of the old pieces waits. */
  private hover(i: number, t: number, to: THREE.Vector3) {
    const { wide, tall: up } = this.old[i];
    const { stage, tall, page } = this;
    const half = PAGE / 2;
    return to.set(page.x + lerp(wide[0], up[0], tall) * half * stage.camera.aspect, page.y + (lerp(wide[1], up[1], tall) + 0.012 * Math.sin(t * 0.8 + i * 2)) * half, 0);
  }

  /** Puts the old pieces and the chain where they are `time` seconds into the fall. `loose` is 0 while they still float. */
  private lay(time: number, t: number, loose: number) {
    const { s, old, chain, places, count, small, tumble } = this;
    old.forEach((piece, i) => {
      const { object, turn } = piece;
      this.hover(i, t, s.a);
      s.q.setFromEuler(s.e.set(turn[0], turn[1] + Math.sin(t * 0.5 + i) * 0.25, turn[2]));
      s.q.premultiply(s.r.setFromAxisAngle(UP, -this.spins[i].left));
      if (loose > 0) {
        tumble!.body(i, time, s.b, s.r);
        s.a.lerp(s.b, loose);
        s.q.slerp(s.r, loose);
      }
      object.position.copy(s.a);
      object.quaternion.copy(s.q);
      object.scale.setScalar(small);
    });

    if (loose > 0) tumble!.links(time, places);
    for (let i = 0; i < count; i++) {
      if (loose >= 1) break;
      this.wait(i, t, s.a);
      const up = this.lift(i);
      s.a.y += up;
      s.a.z += up * 0.5;
      if (loose > 0) s.a.lerp(s.b.fromArray(places, i * 3), loose);
      s.a.toArray(places, i * 3);
    }
    chain.count = count;
    for (let i = 0; i < count; i++) {
      const ends = i === this.broken - 1 ? [i - 1, i] : i === this.broken ? [i, i + 1] : [Math.max(0, i - 1), Math.min(count - 1, i + 1)];
      s.a.fromArray(places, i * 3);
      s.c.fromArray(places, ends[1] * 3).sub(s.b.fromArray(places, ends[0] * 3)).normalize();
      s.q.setFromUnitVectors(ACROSS, s.c).multiply(s.r.setFromAxisAngle(ACROSS, (i % 2 ? Math.PI / 2 : 0) + 0.4));
      chain.setMatrixAt(i, s.m.compose(s.a, s.q, s.one.setScalar(1)));
    }
    chain.instanceMatrix.needsUpdate = true;
  }

  /** How far the waves running through the chain lift one of its links. */
  private lift(i: number) {
    let up = 0;
    const half = i < this.broken ? 0 : 1;
    // The chain is a lot shorter on a phone, so there the wave is shorter too, and slower.
    const { tall } = this;
    const speed = lerp(2.3, 1.15, tall), long = lerp(6, 10, tall), wide = lerp(0.075, 0.03, tall);
    for (const { at, half: from, age, size } of this.waves) {
      const off = Math.abs(i - at) * PITCH - age * speed;
      const near = Math.exp(-(off * off) / wide);
      // It loses a little where it has to jump over the break.
      up += size * near * Math.cos(off * long) * Math.exp(-age * 0.5) * smooth(clamp(age / 0.16)) * (half === from ? 1 : 0.75);
    }
    return up;
  }

  /** What is under a place on the canvas while the old gold is still floating: one of the pieces, a link of the chain, or nothing. */
  private under(x: number, y: number): { piece?: number; link?: number } | null {
    const { s, old, holder, places, stage } = this;
    for (let i = 0; i < old.length; i++) if (this.near(x, y, s.a.setFromMatrixPosition(old[i].object.matrixWorld), 0.42 * this.small)) return { piece: i };
    let best = 34, link = -1;
    for (let i = 0; i < this.count; i++) {
      s.a.fromArray(places, i * 3).applyMatrix4(holder.matrixWorld).project(stage.camera);
      const far = Math.hypot(((s.a.x + 1) * stage.width) / 2 - x, ((1 - s.a.y) * stage.height) / 2 - y);
      if (far < best) [best, link] = [far, i];
    }
    return link < 0 ? null : { link };
  }

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    if (this.before < 0.03) return this.under(x, y) !== null;
    // Any design that is holding still can be spun.
    const held = MOVES.some(([, there], k) => this.before > there && this.before < (MOVES[k + 1]?.[0] ?? 2));
    return held && this.near(x, y, this.s.a.set(0, 0, 0), 1.35);
  }

  tap(x: number, y: number) {
    if (this.before >= 0.03) return this.twirl();
    const hit = this.under(x, y);
    if (hit?.piece !== undefined) {
      // Once round. Pressing again adds another.
      const spin = this.spins[hit.piece];
      spin.left = Math.min(spin.left + TAU, TAU * 3);
    } else if (hit?.link !== undefined) this.wave(hit.link, lerp(0.32, 0.22, this.tall));
  }

  private wave(at: number, size: number) {
    this.waves.push({ at, half: at < this.broken ? 0 : 1, age: 0, size });
    if (this.waves.length > 6) this.waves.shift();
  }

  /** Moves the turns and the waves along. */
  private play(dt: number, t: number) {
    const pull = 3.2;
    for (const spin of this.spins) {
      if (!spin.left) continue;
      const steps = Math.max(1, Math.ceil(dt / 0.01));
      for (let i = 0; i < steps; i++) {
        spin.speed += (pull * pull * spin.left - 2 * pull * spin.speed) * (dt / steps);
        spin.left -= spin.speed * (dt / steps);
      }
      if (Math.abs(spin.left) < 0.001 && Math.abs(spin.speed) < 0.01) spin.left = spin.speed = 0;
    }
    for (const wave of this.waves) wave.age += dt;
    while (this.waves[0]?.age > 5) this.waves.shift();
    // One small wave by itself, soon after the page opens, to show that it can.
    if (!this.hinted && t > 1.5) {
      this.hinted = true;
      this.wave(0, 0.11);
    }
  }

  /** Off past the edges of the screen, each in its own direction. */
  private readonly gone: Perch = {
    place: (i, at, turn) => {
      const far = this.outside * (1.08 + 0.5 * chance(i, 51));
      const { look } = this.s;
      at.set(look.x + Math.cos(this.ways[i]) * far, look.y + Math.sin(this.ways[i]) * far, look.z + (chance(i, 52) - 0.4) * 1.8);
      turn.identity();
      return lerp(0.024, 0.055, chance(i, 5));
    },
  };

  /** A few of those there is no place for keep circling, far back. The rest stay out of sight. */
  private readonly spare: Perch = {
    place: (i, at, turn) => {
      const size = this.gone.place(i, at, turn);
      if (chance(i, 60) > 0.12) return size;
      const reach = 1.9 + 1.5 * chance(i, 11);
      const angle = this.ways[i] + this.time * (0.05 + 0.05 * chance(i, 13));
      const z = Math.sin(angle) * reach * 0.8;
      at.set(Math.cos(angle) * reach, (chance(i, 14) - 0.5) * 0.9 + z * 0.38, z * 0.62 - 1.2);
      return lerp(0.016, 0.036, chance(i, 6)) * (1 - smooth(span(this.progress, 0.9, 0.95)));
    },
  };

  protected draw(p: number, dt: number) {
    const { stage, holder, foundry, s, pointer, tall, flock, ring, drawn } = this;
    const { scene, camera } = stage;
    const idle = this.still ? 0 : 1;
    const t = (foundry.clock.value = this.time * idle);
    const dark = (this.night = this.still ? 0 : NIGHT(p));
    // Until the torch is lit there is enough light left to see the gold by.
    scene.environmentIntensity = lerp(1, lerp(0.36, 0.12, smooth(span(p, 0.18, 0.24))), dark);
    this.play(dt, t);

    // Where the bowl is, and how far it is tipped. At the top of the page nothing leans, or the gold would come away from the words.
    const opening = this.still ? 0 : 1 - smoother(span(p, 0.05, 0.116));
    const rise = this.still ? 1 : smoother(span(p, during(NECKLACE, 0), during(NECKLACE, 0.68)));
    const loose = (1 - opening) * (1 - rise);
    holder.rotation.set((this.still ? 0 : TIP(p)) + pointer.y * 0.06 * loose, pointer.x * 0.1 * loose, 0);
    holder.updateMatrixWorld(true);

    // Camera. From the page it goes down to the bowl, and then up again with the gold.
    if (!this.still) this.plan();
    const { grow } = this;
    const close = this.fit(BOWL_HEIGHT(p), lerp(BOWL_BESIDE(p), BOWL_WIDTH(p), tall)) * grow;
    const above = this.still ? 0 : (tall * DEEP(p) * stage.height) / Math.max(60, 0.63 * stage.height - 228);
    const far = Math.max(this.fit(HEIGHT(p), this.still ? 3 : lerp(BESIDE(p), WIDTH(p), tall)), above);
    s.look.set(0, -0.3 * grow, 0).lerp(this.page, opening).applyMatrix4(holder.matrixWorld);
    s.look.lerp(s.a.set(0, 0, 0), rise);
    const height = lerp(lerp(close, PAGE, opening), far, rise);
    this.shoot(s.look, height);
    // It only moves over once the words are on their way out, or the last of them would be pushed off the page.
    this.aside(this.still ? 1 : smoother(span(p, 0.066, 0.136)), lerp(2.5, 2.8, rise));
    this.outside = height * stage.corner + 0.3;
    camera.updateMatrixWorld();
    this.sheet = opening < 1 && opening > 0 ? this.flat() : null;

    this.drop(p, t);

    // Which two of the designs we are between, and how far the gold has got.
    let k = 0;
    while (k < MOVES.length - 1 && p >= MOVES[k + 1][0]) k++;
    const move = this.still ? 1 : span(p, MOVES[k][0], MOVES[k][1]);
    this.pose(p, t);
    this.bloomed(p, t);
    for (const one of [this.finger, this.bloom, ...Object.values(drawn).map(({ holder }) => holder)]) one.updateMatrixWorld(true);
    this.run(p, k, move);
    for (const n of [NECKLACE, NAME, BUTTERFLY]) {
      const shown = this.still || n > k ? 0 : n < k ? 1 : this.trips[k].drawn(move);
      drawn[n].update(shown, n === k - 1 ? this.trips[k].erased(move) : n < k ? 1 : 0);
    }

    // Their light swings from in front of the ones that face us to above the ones that stand.
    const front = 1 - Math.max(pulse(p, during(FLOWER, 0.2), during(FLOWER, 1), during(NAME, 0), during(NAME, 0.8)), smooth(span(p, during(RING, 0.1), during(RING, 0.9))));
    const setup = p < SWING && !this.still ? "floor" : "wall";
    if (scene.environment !== stage.studio(setup)) stage.light(setup);
    const tilt = studioTilt("wall") * front * smooth(span(p, SWING, during(NECKLACE, 0.75)));
    scene.environmentRotation.set(tilt, 0, 0);
    // While they leave the bowl there is next to nothing left of them, so it doesn't show.
    scene.environmentIntensity *= lerp(1, 0.12, pulse(p, SWING - 0.022, SWING - 0.001, SWING + 0.001, SWING + 0.036));

    // The band of the ring swells out of the thread close behind the front of it, and closes once that has been all the way round.
    // Only then does the setting grow up from it.
    const blend = this.still ? 1 : 1 - Math.exp(-dt * 6);
    this.forged.value = this.still ? 1 : k < RING ? 0 : 0.895 * this.trips[RING].drawn(move) + 0.105 * smooth(span(p, during(RING, 0.86), during(RING, 1.12)));
    ring.recolor(this.metal, blend);
    const arrived = p > 0.974 || this.still;
    ring.update(
      this.still ? {} : { setting: span(p, 0.922, 0.957), seats: span(p, 0.93, 0.95), close: span(p, 0.964, 0.984), pave: arrived ? 1 : 0 },
      dt, this.still ? 1 : smoother(span(p, 0.932, 0.973)), 1.5,
    );

    // The diamonds go with the gold. Some of them set off before it does.
    this.seatRing();
    let f = 0;
    const start = (n: number) => MOVES[n][0] - EARLY[n] * (MOVES[n][1] - MOVES[n][0]);
    while (f < MOVES.length - 1 && p >= start(f + 1)) f++;
    const time = (p - MOVES[f][0]) / (MOVES[f][1] - MOVES[f][0]);
    flock.small.visible = p > MOVES[0][0] && !arrived;
    if (flock.small.visible) flock.fly(f ? this.seats[f - 1] : this.gone, this.seats[f], time, { times: this.times[f], swing: 0.4, wide: 0.08, lift: 1.1, clear: (at) => this.clear(at) });
    flock.light(tilt, dark);
    flock.recolor(this.metal, blend);
    ring.dim(0);
    this.placeBig(f, time, tilt);

    this.shadow.opacity = 0.42 * (1 - dark);
    this.shadow.mesh.visible = dark < 0.98;
    if (this.shadow.mesh.visible) {
      this.shadow.mesh.position.set(s.look.x + 0.12, s.look.y - 0.26, lerp(Math.min(-1.3, foundry.back), -1.5, rise));
      this.shadow.render(stage.renderer, scene, [...foundry.haze, foundry.torch, foundry.sparks]);
    }
  }

  /** The page the words are on is a flat sheet in the same world as the gold. This is how it looks from where we are now. */
  private flat() {
    const { stage, holder, page, s } = this;
    const { width: w, height: h, camera } = stage;
    const unit = h / PAGE;
    // From pixels on the page to the world, through the camera, and back to pixels on the screen.
    s.m.set(1 / unit, 0, 0, page.x - w / 2 / unit, 0, -1 / unit, 0, page.y + h / 2 / unit, 0, 0, 1 / unit, 0, 0, 0, 0, 1);
    s.n.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(holder.matrixWorld).multiply(s.m);
    s.m.set(w / 2, 0, 0, w / 2, 0, -h / 2, 0, h / 2, 0, 0, 0, 0, 0, 0, 0, 1).multiply(s.n);
    const e = s.m.elements;
    // Its depth doesn't matter, only that there is some.
    e[2] = e[6] = e[14] = 0;
    e[10] = 1;
    const by = e[15];
    return `matrix3d(${e.map((n, i) => (i === 10 ? 1 : n / by).toFixed(7)).join()})`;
  }

  /** The old gold floats, falls between the words, lands in the bowl, and melts there. */
  private drop(p: number, t: number) {
    const { foundry, melt, holder, s, stage, old, chain, grow } = this;
    const { crucible } = foundry;
    const { look } = melt;
    const there = p < 0.31 && !this.still;
    chain.visible = there;
    for (const { object } of old) object.visible = there;
    if (there) this.lay(FALL(p), t, smooth(span(p, 0.026, 0.042)));

    crucible.visible = p > 0.03 && p < 0.42 && !this.still;
    crucible.scale.setScalar(grow);
    foundry.pool.visible = foundry.liquid.visible = false;

    // The torch comes in from the upper left. What is nearest the flame goes first.
    const [lit, done] = TORCH;
    look.uHeat.value = smooth(span(p, lit + 0.004, lit + 0.066)) * (1 - 0.3 * smooth(span(p, 0.32, 0.39)));
    look.uFire.value = pulse(p, lit, lit + 0.018, done - 0.012, done + 0.006);
    look.uDark.value = this.night;
    s.a.copy(look.uSpot.value);
    s.a.x += 0.045 * Math.sin(t * 0.9);
    s.a.z += 0.04 * Math.sin(t * 1.3 + 1);
    s.a.multiplyScalar(grow);
    s.b.copy(stage.camera.position).applyMatrix4(s.m.copy(holder.matrixWorld).invert());
    foundry.aim(s.a, s.c.set(-0.47, 0.78, -0.45).setLength(0.98 * grow), pulse(p, lit - 0.026, lit + 0.008, done - 0.006, done + 0.022), look.uFire.value, s.b, look.uFrom.value);
    foundry.torch.scale.setScalar(grow * 0.8);
    look.uFrom.value.divideScalar(grow);

    // What is left in the bowl goes down as the thread is drawn out of it.
    const left = 1 - smooth(span(p, during(NECKLACE, 0.03), during(NECKLACE, 0.48)));
    melt.update(crucible, stage.camera, span(p, lit + 0.02, done - 0.003), crucible.visible ? left : 0);
    this.spring.position.set(0, (melt.surface - 0.03) * grow, 0);
    this.spring.updateMatrixWorld(true);

    s.a.set(0, -0.6 * grow, 0);
    s.b.copy(s.a).applyMatrix4(holder.matrixWorld);
    foundry.glow(1, s.b, 0.9 * grow, 2.3 * grow, look.uHeat.value * 0.34 * (1 - smooth(span(p, 0.35, 0.4))) * this.night);
    foundry.glow(0, s.b, 0, 1, 0);
    const size = stage.renderer.getPixelRatio() * stage.height * 0.085;
    foundry.spray(s.a.copy(look.uSpot.value).multiplyScalar(grow), pulse(p, lit + 0.034, lit + 0.056, done - 0.02, done) * 0.14, 0.7 * grow, size * grow * 0.55);
  }

  /** How the designs hang or stand just now. */
  private pose(p: number, t: number) {
    const { drawn, finger, bloom, pointer } = this;
    const idle = this.still ? 0 : 1;
    const swing = this.whirl.left;
    const sway = Math.sin(t * 0.5) * 0.1 * idle;
    const nod = pointer.y * 0.12, yaw = pointer.x * 0.2;
    for (const [k, lean, y] of [[NECKLACE, 0.04, 0.02], [NAME, 0.02, 0.05], [BUTTERFLY, 0.02, 0.12]] as const) {
      drawn[k].holder.position.y = y;
      drawn[k].holder.rotation.set(lean + nod, sway * 1.7 + yaw - swing, 0);
    }
    finger.rotation.set(0.42 + nod, -0.6 + (1 - smooth(span(p, during(RING, 0.3), 0.978))) * 1.3 * idle + sway * 1.2 + yaw - swing, 0);
    finger.position.y = -0.3;
    // The flower is seen from above while it opens. Then it sits back up.
    const [from, to] = MOVES[FLOWER];
    bloom.rotation.set(lerp(0.78, 0.56, smoother(span(p, to, to + 0.07))) + nod, -0.62 + 1.1 * (1 - smooth(span(p, from, to + 0.06))) + sway + yaw - swing, 0);
    bloom.position.copy(this.s.a.set(0, -0.45, 0).applyEuler(bloom.rotation));
  }

  /** The thread, on its way from one shape to the next. */
  private run(p: number, k: number, move: number) {
    const { thread, trips } = this;
    // Once the band has closed round it, it is out of sight.
    thread.mesh.visible = p > MOVES[0][0] && p < 0.935 && !this.still;
    if (!thread.mesh.visible) return;
    // Straight out of the bowl it is as bright as what is left in there, and it cools on its way up.
    const hot = k ? 0 : 1 - smooth(span(move, 0.42, 0.78));
    thread.run(trips[k], move, hot ? { heat: (at) => 0.96 * hot * Math.exp(-at / 4.6), neck: 1.5 * (1 - span(move, 0.42, 0.46)) } : {});
  }

  /** The flower: a ring first, then a bud on top of it, then all of it open. It folds up again before it goes. */
  private bloomed(p: number, t: number) {
    const { flower, bloom } = this;
    const to = MOVES[FLOWER][1], next = MOVES[NAME][0];
    const fold = span(p, next - 0.026, next + 0.009);
    const grown = smoother(span(p, to - 0.014, to + 0.026)) * (1 - smoother(span(fold, 0.5, 0.96)));
    const open = span(p, to + 0.002, to + 0.054) * (1 - smooth(span(fold, 0, 0.72)));
    bloom.visible = grown > 0.001 && !this.still;
    if (!bloom.visible) return;
    flower.bendStem(0, 0, 1, grown);
    flower.petals.forEach((part, i) => {
      const inner = 1 - i / PETALS;
      flower.shape(part, smoother(span(open, 0.34 * inner, 0.62 + 0.38 * inner)) * (0.985 + 0.015 * Math.sin(t * 0.8 + i)), grown);
    });
    for (const part of flower.sepals) flower.shape(part, smoother(span(open, 0, 0.5)), grown);
    for (const leaf of flower.leaves) flower.placeLeaf(leaf, smoother(span(open, 0.2, 0.9)) * grown, 1);
    flower.setStamens(smoother(span(open, 0.45, 1)) * grown, t);
    flower.cup.scale.setScalar(Math.max(1e-4, grown));
    flower.cup.position.y = FOOT * (1 - grown);
    const { heart } = flower;
    heart.update({ ...FINISHED, setting: grown * smooth(span(open, 0.3, 0.9)), close: span(p, to + 0.048, to + 0.062) * (1 - span(fold, 0, 0.2)) });
    heart.group.visible = open > 0.25;
    heart.gem.visible = false;
  }

  /** The one big diamond, which has a place in every design and ends up in the ring. */
  private placeBig(k: number, time: number, tilt: number) {
    const { ring, drawn, bloom, flower, trips, s } = this;
    const { gem } = ring.model;
    gem.material.uniforms.uTilt.value = tilt;
    // Once it is over the ring, the ring looks after it.
    if (this.still || (k === RING && time >= 0.84)) return;
    gem.visible = this.progress > MOVES[0][0];
    if (!gem.visible) return;
    /** Its place in one of them, how it is turned there, and the way it comes and goes, which is out from between the prongs. */
    const where = (n: number, at: THREE.Vector3, turn: THREE.Quaternion, way: THREE.Vector3) => {
      way.set(0, 1, 0);
      if (n < 0) {
        at.set(this.outside * 0.6, this.outside * 0.9, 1);
        turn.setFromAxisAngle(ACROSS, 0.62);
        return 0.26;
      }
      if (n === FLOWER) {
        const { heart } = flower;
        at.set(0, heart.group.position.y + heart.seat, 0).applyMatrix4(bloom.matrixWorld);
        turn.setFromRotationMatrix(s.m.extractRotation(bloom.matrixWorld));
        way.applyQuaternion(turn).multiplyScalar(1.5);
        return heart.stoneSize;
      }
      if (n === RING) {
        at.set(0, ring.model.seat + 1.5, 0).applyMatrix4(ring.model.group.matrixWorld);
        turn.setFromRotationMatrix(s.m.extractRotation(ring.model.group.matrixWorld));
        way.applyQuaternion(turn).multiplyScalar(0.7);
        return ring.model.stoneSize;
      }
      const { big, holder } = drawn[n];
      at.copy(big.position).applyMatrix4(holder.matrixWorld);
      turn.setFromRotationMatrix(s.m.extractRotation(holder.matrixWorld));
      way.copy(big.facing).applyQuaternion(turn).multiplyScalar(1.3);
      turn.multiply(s.q.setFromUnitVectors(UP, big.facing));
      return big.size;
    };
    const [off, on] = [
      () => [0.3, trips[0].reaches(drawn[NECKLACE].big.late) + 0.14],
      () => [trips[1].leaves(drawn[NECKLACE].big.late) - 0.2, 1.56],
      () => [-EARLY[NAME], trips[2].reaches(drawn[NAME].big.late) + 0.16],
      () => [trips[3].leaves(drawn[NAME].big.late) - 0.3, trips[3].reaches(drawn[BUTTERFLY].big.late) + 0.16],
      () => [-EARLY[RING], 0.84],
    ][k]();
    // It is quick to get out of the flower, which is about to close.
    const e = smoother(Math.pow(span(time, off, on), k === NAME ? 0.62 : 1)), v = 1 - e;
    const sizeA = where(k - 1, s.a, s.qa, s.c), sizeB = where(k, s.b, s.qb, s.one);
    // Out the way it faces, over, and down into the next.
    s.c.add(s.a);
    s.one.add(s.b);
    s.a.multiplyScalar(v * v * v).addScaledVector(s.c, 3 * v * v * e).addScaledVector(s.one, 3 * v * e * e).addScaledVector(s.b, e * e * e);
    const way = Math.sin(e * Math.PI);
    s.qa.slerp(s.qb, e).multiply(s.r.setFromAxisAngle(UP, way * 1.6));
    ring.hold(s.a, s.qa, lerp(sizeA, sizeB, e));
    gem.material.uniforms.uSet.value = 0;
    gem.material.uniforms.uFade.value = 1;
  }

  setMetal(metal: Parameters<BaseScene["setMetal"]>[0]) {
    super.setMetal(metal);
    if (this.still) for (const one of this.ring.model.metals) blendMetal(one, metal, 1);
  }

  dispose() {
    this.flower.dispose();
    this.ring.dispose();
    for (const design of Object.values(this.drawn)) design.dispose();
    this.flock.dispose();
    this.melt.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}
