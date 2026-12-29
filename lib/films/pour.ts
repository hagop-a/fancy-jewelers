import * as THREE from "three";
import { clamp, lerp, pulse, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { Palette, prongs, rope, type Placement } from "@/lib/jewel/parts";
import { v } from "@/lib/jewel/pieces";
import { SoftShadow } from "@/lib/jewel/shadow";
import { createMetal, studioTilt, type Setup } from "@/lib/jewel/studio";
import { films } from ".";
import { curb, lay, LOOP, PARTS, WIRE as THIN } from "./chain";
import { Fall, route } from "./fall";
import { Foundry } from "./foundry";
import { Melt } from "./melt";
import { FANCY, Pen } from "./pen";
import { BaseScene, chance, gutter, samplesHere } from "./scene";
import { Strand } from "./strand";
import { Flock, galaxy, Setting, type Perch } from "./swirl";

/** Half the thickness of the line that is poured. */
const WIRE = 0.028;

/** The middle of the drawing, and the middle and size of the diamond in its window. */
const CX = 1.4, CY = 1.22;
const WINDOW = { x: 1.03, y: 0.53, r: 0.215 };

/**
 * The shop on North Wayne Road, with its name up on the roof, in one line that never lifts and never goes over itself twice.
 * It starts and ends at the corner of the window.
 */
function shop() {
  const pen = new Pen();
  const roof = 1.44, eaves = 1.08, sill = WINDOW.y - WINDOW.r - 0.02, big = 1.28;
  pen.points.push(new THREE.Vector2(1.6, 0));
  Object.assign(pen, { x: 1.6, y: 0 });
  pen.line(0.26, 0).gem(0.044).line(0.26, roof);
  const from = pen.points.length;
  pen.through([[0.2, roof + 0.3], ...FANCY.map(([x, y]): [number, number] => [0.36 + x * big, roof + 0.42 + y * big])]).gem(0.052);
  const to = pen.points.length;
  pen.curve(2.66, roof + 0.62, 2.62, roof + 0.2, 2.54, roof).gem(0.044).line(2.7, eaves).gem(0.044);
  const flaps = 9;
  for (let i = 0; i < flaps; i++) {
    const a = lerp(2.7, 0.1, i / flaps), b = lerp(2.7, 0.1, (i + 1) / flaps);
    pen.curve(a, eaves - 0.13, b, eaves - 0.13, b, eaves).gem(i < flaps - 1 ? 0.038 : 0.044);
  }
  pen.line(0.26, roof).gem(0.044).line(2.54, roof).line(2.54, 0).gem(0.044);
  pen.line(2.3, 0).line(2.3, 0.84).gem(0.034).line(1.86, 0.84).gem(0.034).line(1.86, 0.44).gem(0.04).line(1.86, 0);
  pen.line(1.6, 0).line(1.6, 0.84).gem(0.034).line(0.46, 0.84).gem(0.034).line(0.46, sill).gem(0.034);
  // Along the sill, and once round where the big diamond goes.
  pen.line(WINDOW.x, sill);
  const round = WINDOW.r + 0.02, turns = 60;
  for (let i = 1; i <= turns; i++) {
    const a = -Math.PI / 2 + (i / turns) * TAU;
    pen.line(WINDOW.x + Math.cos(a) * round, WINDOW.y + Math.sin(a) * round);
  }
  pen.line(1.6, sill).gem(0.034);

  // Its corners are eased, the way a poured line would ease them.
  const flat = pen.points;
  const points = flat.map((_, i) => {
    let x = 0, y = 0, w = 0;
    for (let k = -3; k <= 3; k++) {
      const q = flat[clamp(i + k, 0, flat.length - 1)];
      const by = 4 - Math.abs(k);
      x += q.x * by;
      y += q.y * by;
      w += by;
    }
    return v(x / w - CX, y / w - CY, 0);
  });
  // Where it crosses itself, one part has to pass over the other.
  let far = 0;
  points.forEach((p, i) => {
    if (i) far += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    p.z = 0.03 * Math.sin(far * 1.9);
  });
  return { points, gems: pen.gems, name: [from, to] as const };
}

const NIGHT = track([[0, 0], [0.085, 0], [0.15, 1], [0.67, 1], [0.765, 0], [1, 0]]);
/** At the top of the page the picture is this many units high, and that is what the words are measured against. */
const PAGE = 3.7;
/** How much of the bowl is in shot, for a bowl of the ordinary size, and then of the drawing. */
const BOWL_HEIGHT = track([[0.13, 3], [0.2, 2.5], [0.27, 2.1], [0.33, 2.1]]);
const BOWL_WIDTH = track([[0.13, 2.4], [0.2, 2.1], [0.27, 1.8], [0.33, 1.8]]);
/** How wide it has to be on a computer, so that the lip doesn't touch the words. */
const BOWL_BESIDE = track([[0.13, 3.4], [0.2, 3.75], [0.33, 3.75]]);
const HEIGHT = track([[0.34, 3.4], [0.42, 4.7], [0.5, 4.5], [0.64, 3.9], [0.74, 3.55], [1, 3.55]]);
const WIDTH = track([[0.34, 2.6], [0.42, 3.3], [0.64, 3.2], [0.74, 3.05], [1, 3.05]]);
/** How wide it has to be for the words beside it to fit as well. */
const BESIDE = track([[0.34, 2.6], [0.42, 4.4], [0.64, 4.6], [0.74, 5.1], [1, 5.1]]);
/** How far down we look on the table. By the end what's on it faces us. */
const TIP = track([[0, 0], [0.085, 0], [0.155, 0.84], [0.215, 1.06], [0.33, 1.08], [0.42, 0.66], [0.56, 0.9], [0.69, 1], [0.765, Math.PI / 2], [1, Math.PI / 2]]);
/** The table, and what we look at on it or over it. */
const TABLE = -0.93;
const FOCUS = track([[0.34, -0.2], [0.42, 0.1], [0.52, -0.5], [0.64, TABLE], [1, TABLE]]);
/** How high the bowl is held. */
const LIFT = track([[0.345, 0], [0.415, 1.55], [0.45, 1.75]]);
/** When the chain falls. */
const FALL = [0.022, 0.118] as const;
/** How much of the line has been poured. It takes its time over the name. */
const HEAD = track([[0.428, 0], [0.445, 0.03], [0.48, 0.115], [0.595, 0.47], [0.7, 1]]);

/**
 * The chain under the headline falls past the words into a bowl, is melted there, and is poured out as one line that draws the shop.
 * Then the diamonds come back to it.
 */
export class Pour extends BaseScene {
  night = 0;
  protected readonly steps = films.pour.steps;
  protected readonly further = 0.05;
  protected readonly leave = films.pour.leave!;
  private readonly holder = new THREE.Group();
  private readonly foundry = new Foundry(this.holder, this.stage.scene);
  private readonly flock: Flock;
  private readonly gold = createMetal("yellow", { roughness: 0.13 });
  private readonly links = curb(130, this.gold);
  private readonly melt = new Melt(this.foundry.clock);
  /** What the chain has to fall past, the way it goes, and how big the links are. */
  private solid: number[][] = [];
  private way: ReturnType<typeof route> | null = null;
  private fall: Fall | null = null;
  private size = 0.82;
  private places = new Float32Array(0);
  /** The middle of the page, seen from the middle of the bowl. */
  private readonly page = new THREE.Vector3();
  private readonly line: Strand;
  private readonly palette: Palette;
  /** The finished piece, and its chain. On the table it lies on its back. */
  private readonly piece = new THREE.Group();
  private readonly chain = new THREE.Group();
  private readonly set: Setting;
  private readonly shadow: SoftShadow;
  private setup: Setup = "floor";
  /** The way each small diamond goes when it leaves, and how far off is out of sight. */
  private readonly ways: Float32Array;
  private outside = 5;
  private readonly s = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), look: new THREE.Vector3(), tip: new THREE.Vector3(), over: new THREE.Vector3(), lip: new THREE.Vector3(),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, holder, foundry, piece, chain } = this;
    stage.light("floor");
    const samples = samplesHere();

    foundry.round.value = 1;
    this.melt.soften(this.gold);
    this.melt.bake(foundry.clay);
    holder.add(this.links, this.melt.mesh);
    const drawing = shop();
    this.line = new Strand(drawing.points, WIRE, foundry.clock, { reach: 0.34 });
    piece.add(this.line.mesh, this.line.halo!);

    // The chain is fixed to the two ends of the awning, and what holds the big diamond is behind it. In a picture that stands still
    // beside the words it goes straighter up, so that it leaves by the top and not by the sides.
    this.palette = new Palette("yellow", samples);
    const wide = still ? 0.12 : 1;
    for (const side of [-1, 1]) {
      const from = v(side * 1.3, 1.08 - CY + 0.05, 0);
      const curve = new THREE.CatmullRomCurve3([from, v(side * (1.3 + 0.08 * wide), 0.55, -0.01), v(side * (1.3 + 0.25 * wide), 1.6, -0.02), v(side * (1.3 + 0.56 * wide), 3.1, -0.02), v(side * (1.3 + 0.9 * wide), 4.4, -0.02)]);
      chain.add(rope(this.palette, curve, 0.032));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.014, 12, 32), this.palette.metal);
      ring.position.copy(from);
      chain.add(ring);
    }
    const basket = prongs(this.palette, WINDOW.r);
    basket.position.set(WINDOW.x - CX, WINDOW.y - CY, 0);
    this.basket = basket;
    piece.add(chain, basket);
    holder.add(piece);

    this.metals = [this.gold, this.melt.mesh.material, this.line.mesh.material, this.palette.metal, this.palette.links];
    this.flock = new Flock(samples);
    this.flock.lie(this.s.a.set(0, 0, 0), this.tall, 0, 0, 0);
    this.ways = Float32Array.from({ length: this.flock.count }, (_, i) => {
      const at = galaxy(i, 0, this.s.a).applyMatrix4(this.flock.bed.matrixWorld);
      return Math.atan2(at.y, at.x);
    });
    this.set = new Setting(this.spots(drawing), piece, this.passing, this.flock.count, (i) => this.ways[i]);

    this.shadow = new SoftShadow({ width: 11, height: 8, range: 2.4, blur: 0.3, opacity: 0.45, resolution: 768 });
    stage.scene.add(holder, this.flock.small, this.flock.big, this.shadow.mesh);
    this.done();
  }
  private readonly basket: THREE.Group;
  /** How many pixels one unit is, where we are looking. */
  private pixels = 1;

  around(words: number[][]) {
    if (JSON.stringify(words) === JSON.stringify(this.solid)) return;
    this.solid = words;
    this.way = null;
  }

  async warm() {
    if (!this.still) this.plan();
    await super.warm();
  }

  /** Works out the whole fall for a page this shape, with the words where they are. */
  private plan() {
    if (this.way && this.fall) return this.fall;
    const { stage, tall, foundry } = this;
    const { width, height } = stage;
    const unit = height / PAGE, side = gutter(width);
    this.size = lerp(0.82, 0.6, tall);
    const way = (this.way = route({ width, height, unit, y: height * 0.66, left: side, right: width - side, words: this.solid }, this.size, PARTS));
    this.page.set((width / 2 - way.bowl.x) / unit, (way.bowl.y - height / 2) / unit, 0);
    foundry.crucible.scale.setScalar(way.bowl.grow);
    const fall = (this.fall = new Fall(way.chain).work());
    // How it lies in the end is known already, so it is measured now, and not while the page is being scrolled.
    this.places = new Float32Array(way.chain.count * 6);
    fall.read(fall.length, this.places);
    lay(this.links, this.places, this.size);
    this.melt.take(this.links, LOOP, THIN, this.m.makeScale(1 / way.bowl.grow, 1 / way.bowl.grow, 1 / way.bowl.grow));
    return fall;
  }
  private planned = "";

  /** A diamond at every corner, and a row of them all along the name. */
  private spots({ gems, name }: ReturnType<typeof shop>) {
    const { line } = this;
    const front = v(0, 0, 1);
    const spots: Placement[] = [];
    const add = (far: number, size: number) => {
      const position = line.at(far, v(0, 0));
      if (spots.some((o) => Math.hypot(o.position.x - position.x, o.position.y - position.y) < (o.size + size) * 0.94)) return;
      position.z += WIRE * 0.72 + size * 0.24;
      spots.push({ position, facing: front, size, roll: spots.length * 0.7 });
    };
    for (const { at, size } of gems) add(line.far[at], size);
    const [from, to] = name.map((i) => line.far[i]);
    for (let far = from + 0.36; far < to; far += 0.012) add(far, 0.031);
    return spots;
  }

  /** Off past the edges of the screen, each in its own direction. */
  private readonly gone: Perch = {
    place: (i, at, turn) => {
      const far = this.outside * (1.08 + 0.5 * chance(i, 51));
      const { look } = this.s;
      at.set(look.x + Math.cos(this.ways[i]) * far, look.y + Math.sin(this.ways[i]) * far, look.z + (chance(i, 52) - 0.4) * 1.8);
      turn.identity();
      return lerp(0.024, 0.07, Math.pow(chance(i, 5), 2.6)) * this.flock.bed.scale.x;
    },
  };

  /** The ones there is no place for come back with the others, go round behind the piece, and leave again. */
  private readonly passing: Perch = {
    place: (i, at, turn) => {
      const { back } = this;
      const { look } = this.s;
      const mine = clamp(back * 1.35 - 0.35 * chance(i, 53));
      const near = Math.sin(Math.PI * Math.pow(mine, 0.8));
      const far = lerp(this.outside * (1.08 + 0.5 * chance(i, 51)), 1.75 + 0.9 * chance(i, 54), near);
      const a = this.ways[i] + mine * 3.6;
      at.set(look.x + Math.cos(a) * far, look.y + Math.sin(a) * far * lerp(1, 0.86, near), look.z - 0.15 - 0.9 * chance(i, 55) * near);
      turn.identity();
      return lerp(0.02, 0.055, Math.pow(chance(i, 5), 2.6)) * lerp(1, 0.7, this.tall);
    },
  };
  /** On the way back, the ones that have a place set off from where they went. The others are on their own path all along. */
  private readonly comes: Perch = { place: (i, at, turn) => (this.set.holds(i) ? this.gone : this.passing).place(i, at, turn) };
  /** How far along the diamonds' coming back is. */
  private back = 0;

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    if (this.before > 0.9) return this.near(x, y, this.s.a.setFromMatrixPosition(this.piece.matrixWorld), 1.3);
    return this.before < 0.04 && this.near(x, y, this.flock.big.position, this.flock.big.scale.x);
  }

  protected draw(p: number, dt: number) {
    const { stage, holder, foundry, flock, line, piece, s, pointer, tall } = this;
    const { scene, camera } = stage;
    const t = (foundry.clock.value = this.still ? 0 : this.time);
    const dark = (this.night = this.still ? 0 : NIGHT(p));
    // Until the torch is lit there is enough light left to see the gold by.
    scene.environmentIntensity = lerp(1, lerp(0.34, 0.12, smooth(span(p, 0.17, 0.23))), dark);
    // It lies on its back until the page is dark, and is lit from the front once it faces us.
    const setup: Setup = p < 0.5 && !this.still ? "floor" : "wall";
    if (setup !== this.setup) stage.light((this.setup = setup));

    const up = smooth(span(p, 0.62, 0.765));
    const opening = 1 - smoother(span(p, 0.085, 0.165));
    // At the top of the page nothing leans with the pointer, or the chain would come away from the words.
    const loose = (1 - opening) * (1 - up);
    holder.rotation.set(TIP(p) + pointer.y * 0.06 * loose, pointer.x * 0.1 * loose, 0);
    const hang = smoother(span(p, 0.876, 0.935));
    piece.position.set(0, TABLE, 0);
    piece.rotation.set(-Math.PI / 2, 0, 0);
    // As the chain takes its weight it swings round once and settles.
    piece.rotateY((Math.sin(t * 0.5) * 0.09 + pointer.x * 0.2) * hang - this.whirl.left * hang + 0.55 * Math.sin(Math.PI * hang) * (1 - hang * 0.4));
    piece.rotateX(pointer.y * 0.08 * hang);
    holder.updateMatrixWorld(true);

    // Camera. It starts out looking at the page, goes down to the bowl, and then to what is drawn on the table.
    const shape = `${stage.width}x${stage.height}`;
    if (shape !== this.planned) this.way = null;
    this.planned = shape;
    const fall = this.plan();
    const { grow } = this.way!.bowl;
    const drawing = smooth(span(p, 0.34, 0.415));
    const close = this.fit(BOWL_HEIGHT(p), lerp(BOWL_BESIDE(p), BOWL_WIDTH(p), tall)) * grow;
    const height = lerp(lerp(close, PAGE, opening), this.fit(HEIGHT(p), this.still ? 3.5 : lerp(BESIDE(p), WIDTH(p), tall)), drawing);
    // A phone is narrow, so it looks over to the bowl while that is being tipped.
    s.look.set(0.55 * tall * pulse(p, 0.35, 0.4, 0.425, 0.49), lerp(-0.3 * grow, FOCUS(p), drawing), 0).lerp(this.page, opening).applyMatrix4(holder.matrixWorld);
    this.shoot(s.look, height);
    this.pixels = stage.height / height;
    this.spot(lerp(0.34, 0.1, tall), lerp(0.53, 0.5, tall) - 0.12 * this.low, 0, s.a);
    flock.lie(s.a, tall, pointer.y * 0.07, pointer.x * 0.08, t, this.low);
    this.aside(1 - opening, 2.8);
    // The picture sits to one side, or on a phone higher up and in the end smaller, so the far edge is further than halfway.
    this.outside = height * Math.max(Math.hypot((0.72 - 0.22 * tall) * camera.aspect, 0.5 + 0.13 * tall), stage.corner) + 0.3;
    camera.updateMatrixWorld();

    this.drop(p, t, fall);
    const landing = this.draw_(p, t);
    this.fires(p, t, dark, landing);

    // The diamonds go off past the edges of the screen, and come back once there is somewhere for them to be.
    const leave = span(p, 0.018, 0.115), back = (this.back = this.still ? 1 : span(p, 0.735, 0.88));
    flock.small.visible = leave < 1 || back > 0;
    if (flock.small.visible) {
      const clear = (at: THREE.Vector3) => this.clear(at);
      if (back > 0) flock.fly(this.comes, this.set, back, { swing: 0.9, clear });
      else flock.fly(flock.swirl, this.gone, leave, { swing: 0.9, wide: 0.05, stagger: 0.3, clear });
    }
    this.placeBig(p, t);
    flock.light(setup === "wall" ? studioTilt("wall") : 0, dark);
    flock.recolor(this.metal, this.still ? 1 : 1 - Math.exp(-dt * 6));

    this.shadow.opacity = lerp(0.36, 0.5, up) * (1 - dark);
    this.shadow.mesh.visible = dark < 0.98;
    if (this.shadow.mesh.visible) {
      this.shadow.mesh.position.set(s.look.x + 0.07, s.look.y - 0.12, lerp(Math.min(-1.1, foundry.back), TABLE - 0.34, up));
      this.shadow.render(stage.renderer, scene, [...foundry.haze, foundry.torch, foundry.sparks, line.halo!]);
    }
  }

  /** The chain lets go of the headline, slides off the words and piles up in the bowl, and there it melts. */
  private drop(p: number, t: number, fall: Fall) {
    const { links, melt, foundry, holder, s, stage } = this;
    const { crucible } = foundry;
    const { look } = melt;
    const grow = this.way!.bowl.grow;
    const there = p < 0.42 && !this.still;
    links.visible = there && p < 0.33;
    crucible.visible = p > 0.008 && p < 0.55 && !this.still;
    foundry.pool.visible = false;

    if (links.visible) {
      fall.read(span(p, ...FALL) * (p < FALL[0] ? 0 : fall.length), this.places);
      // As the page opens it is laid along the line, from left to right.
      const { count } = this.way!.chain;
      lay(links, this.places, this.size, (i) => smooth(span(t, 0.35 + (i / count) * 1.0, 0.6 + (i / count) * 1.0)));
    }

    // The torch comes in from the upper left. What is nearest the flame goes first.
    look.uHeat.value = smooth(span(p, 0.196, 0.285)) * (1 - 0.12 * smooth(span(p, 0.33, 0.4)));
    look.uFire.value = pulse(p, 0.186, 0.206, 0.322, 0.345);
    look.uDark.value = this.night;
    s.a.copy(look.uSpot.value);
    s.a.x += 0.045 * Math.sin(t * 0.9);
    s.a.z += 0.04 * Math.sin(t * 1.3 + 1);
    s.a.multiplyScalar(grow);
    s.b.copy(stage.camera.position).applyMatrix4(this.m.copy(holder.matrixWorld).invert());
    foundry.aim(s.a, s.c.set(-0.47, 0.78, -0.45).setLength(0.98 * grow), pulse(p, 0.15, 0.196, 0.328, 0.365), look.uFire.value, s.b, look.uFrom.value);
    foundry.torch.scale.setScalar(grow * 0.8);
    look.uFrom.value.divideScalar(grow);
  }

  /** The line, and the bowl going along above the end of it. Says where the gold is landing, if it is. */
  private draw_(p: number, t: number) {
    const { line, foundry, holder, s, basket, chain, stage } = this;
    const { crucible } = foundry;
    const head = this.still ? line.length : HEAD(p) * line.length;
    line.look.uFresh.value = this.still ? 0 : 1 - smooth(span(p, 0.692, 0.775));
    line.look.uCool.value = lerp(5, 13, smooth(span(p, 0.47, 0.66)));
    line.show(0, p < 0.428 && !this.still ? 0 : Math.max(0.001, head));
    const ready = smooth(span(p, 0.852, 0.874));
    basket.scale.setScalar(Math.max(1e-4, ready));
    basket.visible = ready > 0;
    const down = smoother(span(p, 0.828, 0.88));
    chain.visible = down > 0;
    chain.position.y = (1 - down) * 2.6;

    // Where the end of it is, and a smoother path for whoever is holding the bowl.
    line.at(head, s.tip);
    s.over.set(0, 0, 0);
    for (let k = -4; k <= 4; k++) s.over.addScaledVector(line.at(head + k * 0.3, s.c), 1 / 9);
    const lifted = smoother(span(p, 0.345, 0.415));
    // It is tipped just as far as it takes for what is left to run out.
    const left = 1 - span(p, 0.428, 0.6);
    const grow = this.way!.bowl.grow;
    crucible.rotation.z = this.melt.tip(left) * smoother(span(p, 0.365, 0.42));
    crucible.position.set(0, 0, 0);
    crucible.scale.setScalar(lerp(grow, 1, lifted));
    const lip = foundry.spout(s.lip);
    // It rises into place from under the page. Later it goes up out of sight, and only the thread of gold is left.
    const under = -1.5 * grow * (1 - smoother(span(p, 0.006, 0.04)));
    const out = (stage.height / 2 / this.pixels + 1.6) / Math.cos(Math.min(TIP(p), 1));
    // Gold leaves the lip going left, so it is held a little to the right of where that lands.
    crucible.position.set((s.over.x + 0.44 - lip.x) * lifted, LIFT(p) + under + out * smooth(span(p, 0.448, 0.545)), -s.over.y * lifted);
    foundry.spout(lip);
    this.melt.update(crucible, stage.camera, span(p, 0.212, 0.326), p < 0.55 ? left : 0);
    const starts = span(p, 0.408, 0.428), ends = span(p, 0.695, 0.715);
    const pouring = starts > 0 && ends < 1 && !this.still;
    foundry.liquid.visible = pouring;
    if (!pouring) return null;
    const land = s.tip.set(s.tip.x, TABLE + 0.02, -s.tip.y);
    // It comes from over our heads, so it is kept from looking thicker the nearer it is.
    const eye = stage.camera.position.z;
    const there = eye - s.a.copy(land).applyMatrix4(holder.matrixWorld).z;
    foundry.pour(lip, land, starts * starts, ends * ends, t, 0.062, (at) => clamp((eye - s.a.copy(at).applyMatrix4(holder.matrixWorld).z) / there, 0.05, 1));
    return starts >= 1 && ends <= 0 ? land : null;
  }

  /** The torch, the sparks and the glow in the air. */
  private fires(p: number, t: number, dark: number, landing: THREE.Vector3 | null) {
    const { foundry, holder, s, stage, melt } = this;
    const { crucible } = foundry;
    const grow = crucible.scale.x;
    s.a.copy(crucible.position).setY(crucible.position.y - 0.6 * grow);
    s.b.copy(s.a).applyMatrix4(holder.matrixWorld);
    foundry.glow(1, s.b, 0.9 * grow, 2.3 * grow, melt.look.uHeat.value * 0.34 * (1 - smooth(span(p, 0.5, 0.56))) * dark);
    const size = stage.renderer.getPixelRatio() * stage.height * 0.085;
    if (landing) {
      s.b.copy(landing).applyMatrix4(holder.matrixWorld);
      foundry.glow(0, s.b, 0, 1.15, dark * (0.92 + 0.08 * Math.sin(t * 9)));
      foundry.spray(landing, 0.55, 0.42, size * 0.8);
    } else {
      foundry.glow(0, s.b, 0, 1, 0);
      foundry.spray(s.a.copy(melt.look.uSpot.value).multiplyScalar(grow), pulse(p, 0.225, 0.255, 0.31, 0.335) * 0.14, 0.7 * grow, size * grow * 0.55);
    }
  }

  /** The big diamond leaves with the others, and comes back last, to the window. */
  private placeBig(p: number, t: number) {
    const { flock, piece, s } = this;
    const { bed } = flock;
    const back = this.still ? 1 : smoother(span(p, 0.785, 0.88));
    const leave = smoother(span(p, 0.018, 0.105));
    flock.big.visible = leave < 1 || back > 0;
    if (!flock.big.visible) return;
    if (back > 0) {
      s.b.set(WINDOW.x - CX, WINDOW.y - CY, 0.075).applyMatrix4(piece.matrixWorld);
      s.a.set(s.look.x + 0.9, s.look.y + this.outside, s.look.z + 1.6).lerp(s.b, back);
      s.a.z += Math.sin(Math.PI * back) * 0.5;
      s.q.setFromRotationMatrix(this.m.extractRotation(piece.matrixWorld)).multiply(s.r.setFromUnitVectors(UP, FRONT));
      s.q.multiply(s.r.setFromAxisAngle(UP, (1 - back) * 7));
      flock.hold(s.a, s.q, WINDOW.r);
      return;
    }
    s.a.copy(bed.position);
    s.b.set(s.look.x + 1.4, s.look.y + this.outside * 1.15, 0.6);
    s.a.lerp(s.b, leave);
    flock.hold(s.a, flock.face(t * 0.35 - this.whirl.left + leave * 4, s.q), flock.heart);
  }
  private readonly m = new THREE.Matrix4();

  dispose() {
    this.flock.dispose();
    this.palette.dispose();
    this.melt.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const FRONT = new THREE.Vector3(0, 0, 1);
