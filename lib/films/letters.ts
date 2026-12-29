import gsap from "gsap";
import * as THREE from "three";
import { lettering, loadLettering } from "@/lib/fonts";
import { clamp, lerp, pulse, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { SAMPLE_NAME } from "@/lib/jewel/names";
import { nameParts } from "@/lib/jewel/pieces";
import { SoftShadow } from "@/lib/jewel/shadow";
import { createMetal, studioTilt, type Setup } from "@/lib/jewel/studio";
import { films } from ".";
import { curb, LOOP, PITCH, WIRE as THIN } from "./chain";
import { BOWL, Foundry } from "./foundry";
import { Glints, shine } from "./glints";
import { Melt } from "./melt";
import { Mold } from "./mold";
import { BaseScene, chance, gutter, samplesHere } from "./scene";
import { Flock, Setting, takeStones, type Perch } from "./swirl";

const NIGHT = track([[0, 0], [0.045, 0], [0.13, 1], [0.8, 1], [0.885, 0], [1, 0]]);
const HEIGHT = track([[0, 3.7], [0.05, 3.7], [0.14, 3.75], [0.2, 2.7], [0.27, 2.1], [0.33, 2.1], [0.4, 4.1], [0.47, 2.9], [0.6, 3.1], [0.7, 3.2], [0.83, 3.2], [0.92, 3.5], [1, 3.5]]);
/** On a phone it is the width that counts, and there we go along the word as the gold does. */
const WIDTH = track([[0, 0], [0.05, 0], [0.14, 2.5], [0.2, 2.15], [0.27, 1.8], [0.33, 1.8], [0.4, 3], [0.465, 1.75], [0.57, 1.8], [0.63, 2.95], [1, 2.95]]);
/** How wide it has to be for the words beside it to fit as well. */
const BESIDE = track([[0, 0], [0.13, 2], [0.2, 3.6], [0.33, 3.75], [0.4, 4], [0.47, 4.65], [0.83, 4.65], [0.92, 5], [1, 5]]);
/** How far down we look on the table. We are almost over the bowl while the gold melts. By the end what's on the table faces us. */
const TIP = track([[0, 0.12], [0.05, 0.12], [0.14, 0.86], [0.205, 1.34], [0.33, 1.36], [0.42, 0.98], [0.6, 1.1], [0.66, 1.16], [0.755, Math.PI / 2], [1, Math.PI / 2]]);
const TABLE = -0.93;
const FOCUS = track([[0, 0], [0.05, 0], [0.14, -0.28], [0.2, -0.5], [0.33, -0.5], [0.4, -0.05], [0.47, TABLE], [1, TABLE]]);
/** How high the bowl is held. */
const LIFT = track([[0, -3.4], [0.05, -3.4], [0.13, 0], [0.345, 0], [0.415, 1.55], [0.45, 1.75]]);
/** How far the gold has run. */
const FRONT = track([[0.426, -0.02], [0.44, 0.03], [0.5, 0.3], [0.59, 1.02], [0.61, 1.2]]);

/** A name, with the mold it is poured into and the places for its diamonds. */
type Word = {
  parts: ReturnType<typeof nameParts>;
  mold: Mold;
  set: Setting;
  count: number;
  /** The little beads of gold that hold the diamonds in. */
  beads: THREE.Object3D[];
};

/** The chain under the headline is melted and poured into a name. The night's stars come down to sit on it. */
export class Letters extends BaseScene {
  night = 0;
  protected readonly steps = films.letters.steps;
  protected readonly further = 0.05;
  private readonly holder = new THREE.Group();
  private readonly foundry = new Foundry(this.holder, this.stage.scene);
  private readonly flock: Flock;
  private readonly glints: Glints;
  private readonly polestar = shine();
  private readonly gold = createMetal("yellow", { roughness: 0.13 });
  private readonly chain = curb(130, this.gold);
  private readonly melt = new Melt(this.foundry.clock);
  /** The table, and the piece on it. Until it is lifted it lies on its back. */
  private readonly table = new THREE.Group();
  private readonly piece = new THREE.Group();
  private readonly shadow: SoftShadow;
  private word!: Word;
  private setup: Setup = "floor";
  /** What has been asked for, and what is there now. */
  private wanted = SAMPLE_NAME;
  private text = SAMPLE_NAME;
  /** One name being melted down into a line of gold, and the line becoming the next. */
  private readonly act = { away: 0, melt: 0, tall: 1, heart: 0, count: 0 };
  private turn: gsap.core.Timeline | null = null;
  private readonly s = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), look: new THREE.Vector3(), land: new THREE.Vector3(), at: new THREE.Vector3(),
    x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), one: new THREE.Vector3(),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(), m: new THREE.Matrix4(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, holder, foundry, table } = this;
    stage.light("floor");
    foundry.round.value = 1;
    foundry.pool.visible = false;
    this.melt.soften(this.gold);
    this.melt.bake(foundry.clay);
    this.flock = new Flock(samplesHere());
    this.glints = new Glints(this.flock.small, foundry.clock);
    table.position.y = TABLE;
    table.rotation.x = -Math.PI / 2;
    table.add(this.piece);
    holder.add(table, this.melt.mesh);
    this.shadow = new SoftShadow({ width: 11, height: 8, range: 2.4, blur: 0.3, opacity: 0.45, resolution: 768 });
    // The bowl can pass in front of it.
    this.polestar.material.depthTest = true;
    stage.scene.add(holder, this.chain, this.flock.small, this.flock.big, this.glints.points, this.polestar, this.shadow.mesh);
  }

  async warm() {
    await loadLettering();
    this.show(this.build(this.text));
    this.done();
    await super.warm();
  }

  private build(text: string): Word {
    const parts = nameParts({ metal: this.metal, samples: samplesHere(), fonts: lettering, text, chain: 3.4 });
    const spots = takeStones(parts.letters);
    const beads: THREE.Object3D[] = [];
    parts.letters.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) beads.push(o);
    });
    const mold = new Mold(parts.plate, parts.scale, parts.origin, this.foundry.clock, /[\u0590-\u08ff]/.test(text));
    return { parts, mold, beads, count: spots.length, set: new Setting(spots, parts.letters, this.stars, this.flock.count, (i) => this.way(i), spots.length) };
  }

  /** Puts a name in place of whatever is there. */
  private show(word: Word) {
    const old = this.word as Word | undefined;
    if (old) {
      this.table.remove(old.mold.mesh);
      this.piece.remove(old.parts.letters, old.parts.hanger);
      for (const group of [old.parts.letters, old.parts.hanger]) {
        group.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose();
          if (o instanceof THREE.InstancedMesh) o.dispose();
        });
      }
      old.parts.palette.dispose();
      old.mold.dispose();
    }
    this.word = word;
    const { palette, letters, hanger } = word.parts;
    this.table.add(word.mold.mesh);
    this.piece.add(letters, hanger);
    this.metals = [this.gold, this.melt.mesh.material, palette.metal, palette.satin, palette.links];
    this.settings = [palette.setting];
  }

  setName(name: string) {
    const text = name.trim() || SAMPLE_NAME;
    if (text === this.wanted) return;
    this.wanted = text;
    // The letters may need a part of the typeface that hasn't been fetched.
    loadLettering(text).then(() => {
      if (this.wanted !== text || !this.word || this.gone) return;
      if (this.still || this.before < 0.9) {
        this.turn = null;
        Object.assign(this.act, { away: 0, melt: 0, tall: 1, heart: 0 });
        this.text = text;
        this.show(this.build(text));
        this.refresh();
      } else this.recast(text);
    });
  }
  private gone = false;

  /** The diamonds lift off, the name melts down to a line of gold, and the line rises again as another name. */
  private recast(text: string) {
    const { act } = this;
    const next = this.build(text);
    act.count ||= this.word.count;
    this.turn = gsap
      .timeline({ paused: true })
      .to(act, { away: 1, duration: 0.6, ease: "power2.in" }, 0)
      .to(act, { melt: 1, duration: 0.5, ease: "power1.in" }, 0.1)
      .to(act, { tall: 0.03, duration: 0.42, ease: "power3.in" }, 0.42)
      .addLabel("line", 0.84)
      .to(act, { count: next.count, duration: 0.4, ease: "none" }, "line")
      .add(() => {
        // The heart stays where it was, and then moves to where the new letters need it.
        act.heart += this.word.parts.heart - next.parts.heart;
        this.text = text;
        this.show(next);
      }, "line")
      .to(act, { heart: 0, duration: 0.7, ease: "power2.inOut" }, "line+=0.02")
      .to(act, { tall: 1, duration: 0.62, ease: "back.out(1.5)" }, "line+=0.06")
      .to(act, { melt: 0, duration: 1.1, ease: "power1.inOut" }, "line+=0.4")
      .to(act, { away: 0, duration: 1.15, ease: "none" }, "line+=0.75");
  }

  /** Round the brightest star, which is up and to the right, everything turns slowly. */
  private way(i: number) {
    return chance(i, 61) * TAU;
  }

  private readonly stars: Perch = {
    place: (i, at, turn) => {
      const { aspect } = this.stage.camera;
      const angle = this.way(i) + this.time * 0.006 + this.progress * 0.5;
      const far = 0.16 + 3 * Math.pow(chance(i, 62), 0.62) * Math.max(1, aspect / 1.6);
      this.spot(this.pole.x + (Math.cos(angle) * far) / aspect, this.pole.y + Math.sin(angle) * far, lerp(-1.2, -4.5, chance(i, 63)), at);
      turn.identity();
      return lerp(0.007, 0.024, Math.pow(chance(i, 5), 2.4)) * this.dusk;
    },
  };
  /** Where that star is on the screen. */
  private get pole() {
    return { x: lerp(0.3, 0.56, this.tall), y: lerp(0.66, 0.44, this.tall) };
  }
  /** The stars that aren't needed fade with the night. */
  private dusk = 1;

  /** While one name becomes another, its diamonds wait round it. */
  private readonly waiting: Perch = {
    place: (i, at, turn) => {
      const angle = this.way(i) + this.time * 0.5;
      const far = 0.86 + 0.34 * chance(i, 71);
      at.set(Math.cos(angle) * far * lerp(1.32, 1.1, this.tall), Math.sin(angle) * far * 0.8, 0.35 + 0.5 * chance(i, 72)).applyMatrix4(this.piece.matrixWorld);
      turn.identity();
      return i < this.act.count ? 0.034 : 0;
    },
  };

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    if (this.before > 0.9) return this.near(x, y, this.s.a.setFromMatrixPosition(this.piece.matrixWorld), 1.2);
    return this.before < 0.04 && this.near(x, y, this.flock.big.position, this.flock.big.scale.x);
  }

  protected draw(p: number, dt: number) {
    const { stage, holder, foundry, flock, piece, s, pointer, tall, word, act } = this;
    const { scene, camera } = stage;
    const { letters, hanger, middle, palette } = word.parts;
    const t = (foundry.clock.value = this.still ? 0 : this.time);
    const dark = (this.night = this.still ? 0 : NIGHT(p));
    if (this.turn && this.turn.time(this.turn.time() + dt).progress() >= 1) this.turn = null;

    // Dark while the gold is hot, and then moonlight to see it by.
    const moon = smooth(span(p, 0.7, 0.78));
    scene.environmentIntensity = lerp(1, lerp(lerp(0.36, 0.13, smooth(span(p, 0.16, 0.22))), 0.52, moon), dark);
    const setup: Setup = p < 0.55 && !this.still ? "floor" : "wall";
    if (setup !== this.setup) stage.light((this.setup = setup));

    const up = smooth(span(p, 0.62, 0.755));
    holder.rotation.set(TIP(p) + pointer.y * 0.06 * (1 - up), pointer.x * 0.08 * (1 - up), 0);
    const down = smoother(span(p, 0.845, 0.905));
    const hang = smoother(span(p, 0.885, 0.94));
    piece.rotation.set(0, 0, 0);
    // As the chain takes its weight it swings round once and settles.
    piece.rotateY((Math.sin(t * 0.5) * 0.09 + pointer.x * 0.2) * hang - this.whirl.left * hang + 0.5 * Math.sin(Math.PI * hang) * (1 - hang * 0.4));
    piece.rotateX(pointer.y * 0.08 * hang);

    // Camera. While the gold runs we go along with it, further on a phone.
    const opening = 1 - smooth(span(p, 0.045, 0.14));
    // A shorter chain gets a smaller bowl, and we go closer to it.
    const close = lerp(1, this.grow, (1 - opening) * (1 - smooth(span(p, 0.335, 0.4))));
    const height = this.fit(HEIGHT(p), lerp(BESIDE(p), WIDTH(p), tall)) * close;
    const follow = smooth(span(p, 0.4, 0.45)) * (1 - smooth(span(p, 0.565, 0.635)));
    word.mold.at(clamp(FRONT(p)), s.at);
    const higher = middle * 0.8 * down;
    s.look.set(s.at.x * follow * lerp(0.34, 0.78, tall), FOCUS(p) * close, -higher);
    holder.updateMatrixWorld(true);
    s.look.applyMatrix4(holder.matrixWorld);
    this.shoot(s.look, height);
    this.spot(lerp(0.34, 0.1, tall), lerp(0.53, 0.5, tall) - 0.12 * this.low, 0, s.a);
    flock.lie(s.a, tall, pointer.y * 0.07, pointer.x * 0.08, t, this.low);
    this.aside(1 - opening, 2.9);
    camera.updateMatrixWorld();

    if (p > 0.05 || this.time < 0.1) this.measure(height);
    this.drape(p, t, height);
    this.cast(p, t, dark);

    // The letters come up out of the mold still glowing, and cool as they turn to us.
    const risen = this.still ? 1 : smooth(span(p, 0.604, 0.652));
    letters.visible = risen > 0;
    letters.position.z = lerp(-0.21, 0, risen) + 0.1 * Math.sin(Math.PI * smooth(span(p, 0.652, 0.76)));
    letters.scale.set(1, act.tall, lerp(0.35, 1, act.tall));
    palette.glow.value = Math.max(act.melt, this.still ? 0 : 1 - smooth(span(p, 0.64, 0.735)));
    // They are only raised once there is something for them to hold. Until then the gold is smooth.
    const held = this.still ? 1 : smooth(span(p, 0.725, 0.8)) * (1 - act.away);
    for (const bead of word.beads) {
      bead.visible = held > 0;
      bead.position.z = -0.03 * (1 - held);
    }
    hanger.visible = down > 0;
    hanger.position.y = (1 - down) * 2.7 + act.heart;

    // The diamonds go up to be stars, and come down again once there is somewhere for them to sit.
    this.dusk = this.still ? 0 : 1 - smooth(span(p, 0.81, 0.885));
    const leave = span(p, 0.03, 0.16), land = this.still ? 1 : span(p, 0.715, 0.835);
    piece.updateMatrixWorld(true);
    const clear = (at: THREE.Vector3) => this.clear(at) * this.beside(at, p);
    if (act.away > 0) flock.fly(this.waiting, word.set, 1 - act.away, { swing: 0.7, wide: 0.1, lift: 0.5, stagger: 0.55 });
    else if (land > 0) flock.fly(this.stars, word.set, land, { swing: 0.35, wide: -0.1, lift: 1.1, stagger: 0.55, clear });
    else flock.fly(flock.swirl, this.stars, leave, { swing: 0.8, wide: 0.1, lift: 0.9, stagger: 0.35, clear });
    const tilt = setup === "wall" ? studioTilt("wall") : 0;
    // By moonlight there is a little to catch on every face.
    flock.light(tilt, dark * lerp(1, 0.45, moon));
    flock.recolor(this.metal, this.still ? 1 : 1 - Math.exp(-dt * 6));
    const pixels = stage.renderer.getPixelRatio() * Math.min(1, stage.height / 760);
    this.glints.show(dark * smooth(span(p, 0.05, 0.1)) * lerp(1, 0.62, smooth(span(p, 0.8, 0.84))), pixels);
    const pave = palette.pave.uniforms;
    pave.uTilt.value = tilt;
    pave.uDark.value = dark * 0.45;
    this.brightest(p, t, dark);

    this.shadow.opacity = lerp(0.36, 0.5, up) * (1 - dark);
    this.shadow.mesh.visible = dark < 0.98;
    if (this.shadow.mesh.visible) {
      this.shadow.mesh.position.set(s.look.x + 0.07, s.look.y - 0.12, lerp(Math.min(-1.1, foundry.back), TABLE - 0.3, up));
      this.shadow.render(stage.renderer, scene, [...foundry.haze, foundry.torch, foundry.sparks, word.mold.mesh, this.glints.points, this.polestar]);
    }
  }

  /** Stars keep clear of the name while it is being made. */
  private beside(at: THREE.Vector3, p: number) {
    const there = pulse(p, 0.36, 0.42, 0.7, 0.74);
    if (!there) return 1;
    const q = this.s.b.copy(at).project(this.stage.camera);
    const c = this.s.c.set(0, TABLE, 0).applyMatrix4(this.holder.matrixWorld).project(this.stage.camera);
    const wide = lerp(0.5, 1.2, this.tall), high = lerp(0.42, 0.22, this.tall);
    const off = Math.hypot((q.x - c.x) / wide, (q.y - c.y) / high);
    return 1 - there * smooth(span(off, 1.25, 0.85));
  }

  /**
   * The chain: straight under the headline at first. Then its middle sinks as its ends come together, the way a necklace hangs,
   * and it is let down into the bowl, where it winds up in a double spiral.
   */
  private drape(p: number, t: number, height: number, whole = false) {
    const { chain, holder, stage, s, tall } = this;
    chain.visible = p < 0.34 && !this.still;
    if (!chain.visible) return;
    const wide = height * stage.camera.aspect;
    const size = lerp(0.82, 0.6, tall);
    // The outside of its end links lines up with the margins.
    const long = Math.min(9.6, wide * (1 - (2 * gutter(stage.width)) / stage.width) - (0.25 - PITCH) * size);
    // Measured at the top of the page, and the same length from then on.
    if ((p <= 0.05 || !this.long) && this.long !== long) {
      this.long = long;
      this.grow = clamp(long / 4.6, 0.55, 1);
      this.measured = false;
    }
    const round = BOWL * this.grow, off = 0.055 * size;
    const half = this.long / 2;
    const count = Math.min(chain.instanceMatrix.count, Math.round((half * 2) / (PITCH * size)));
    const gap = (half * 2) / count;
    chain.count = count;

    const folded = smoother(span(p, 0.045, 0.135));
    const wideOpen = lerp(half, 0.13, folded);
    const laid = (half + 0.1) * smooth(span(p, 0.128, 0.205));
    // How far from the middle it bends: sinh(u) / u = half / wideOpen.
    const ratio = half / wideOpen;
    let u = ratio < 3 ? Math.sqrt(Math.max(1e-6, 6 * (ratio - 1))) : Math.log(2 * ratio) + Math.log(Math.log(2 * ratio));
    for (let k = 0; k < 7; k++) u -= (Math.sinh(u) - ratio * u) / (Math.cosh(u) - ratio || 1e-6);
    const bend = Math.min(1e5, wideOpen / Math.max(u, 1e-5));

    const floor = off - round;
    s.a.set(0, -0.16 * height, 0).lerp(s.b.set(0, floor, 0).applyMatrix4(holder.matrixWorld), smoother(span(p, 0.045, 0.14)));
    s.x.set(1, 0, 0).transformDirection(holder.matrixWorld);
    s.y.set(0, 1, 0).transformDirection(holder.matrixWorld);
    s.z.set(0, 0, 1).transformDirection(holder.matrixWorld);
    for (let i = 0; i < count; i++) {
      const along = (i + 0.5) * gap - half;
      const side = Math.sign(along) || 1;
      const past = Math.abs(along) - laid;
      // Hanging.
      const out = Math.max(0, past);
      const reach = Math.hypot(bend, out);
      s.at.copy(s.a).addScaledVector(s.x, side * bend * Math.asinh(out / bend)).addScaledVector(s.y, reach - bend);
      const sway = Math.sin(t * 1.3 + out * 1.6) * 0.012 * Math.min(1, out) * folded;
      s.at.addScaledVector(s.x, sway);
      s.b.copy(s.x).multiplyScalar(bend / reach).addScaledVector(s.y, (side * out) / reach);
      s.c.crossVectors(s.z, s.b);
      s.q.setFromRotationMatrix(s.m.makeBasis(s.b, s.c, s.z));
      const lying = smooth(span(past, 0.1, -0.12)) * smooth(span(laid, 0, 0.2));
      if (lying > 0) {
        // Wound up on the bottom of the bowl, going round as more of it comes down.
        const deep = Math.max(0, -past);
        const angle = Math.sqrt((2 * deep) / 0.048);
        const far = 0.048 * angle;
        const a = angle + (side < 0 ? Math.PI : 0) + 0.5;
        const ca = Math.cos(a), sa = Math.sin(a);
        const y = -Math.sqrt(Math.max(0.01, round * round - far * far)) + off;
        s.land.set(far * ca, y, -far * sa).applyMatrix4(holder.matrixWorld);
        s.at.lerp(s.land, lying);
        // It runs outward and round, and faces the middle of the bowl.
        const swing = angle / Math.hypot(1, angle), grow = 1 / Math.hypot(1, angle);
        s.b.set(ca * grow - sa * swing, 0, -(sa * grow + ca * swing)).multiplyScalar(-side);
        s.one.set(-far * ca, -y, far * sa).normalize();
        s.b.addScaledVector(s.one, -s.b.dot(s.one)).normalize();
        s.c.crossVectors(s.one, s.b);
        s.r.setFromRotationMatrix(s.m.makeBasis(s.b, s.c, s.one)).premultiply(holder.quaternion);
        s.q.slerp(s.r, lying);
      }
      // As the page opens it is laid along the line, from left to right.
      const come = whole ? 1 : smooth(span(this.time, 0.35 + (i / count) * 1.0, 0.6 + (i / count) * 1.0));
      chain.setMatrixAt(i, s.m.compose(s.at, s.q, s.one.setScalar(Math.max(1e-4, size * come))));
    }
    chain.instanceMatrix.needsUpdate = true;
  }
  private long = 0;
  /** How big the bowl is. */
  private grow = 1;

  /** Measures the chain as it is going to lie in the bowl, before it gets there. */
  private measure(height: number) {
    if (this.measured || this.still) return;
    this.drape(0.205, 0, height, true);
    this.melt.take(this.chain, LOOP, THIN, this.s.m.makeScale(1 / this.grow, 1 / this.grow, 1 / this.grow).multiply(this.into.copy(this.holder.matrixWorld).invert()));
    this.measured = true;
  }
  private measured = false;
  private readonly into = new THREE.Matrix4();

  private readonly lip = new THREE.Vector3();

  /** The bowl, the torch, and the gold running through the mold. */
  private cast(p: number, t: number, dark: number) {
    const { foundry, holder, s, stage, word, table } = this;
    const { crucible } = foundry;
    const { mold } = word;
    const { melt } = this;
    const { look: hot } = melt;
    crucible.visible = p > 0.05 && p < 0.55 && !this.still;

    // It is carried over the start of the word, tipped, and then goes up out of the way.
    s.land.copy(mold.enter).applyMatrix4(s.m.copy(table.matrix));
    const lifted = smoother(span(p, 0.345, 0.415));
    const { grow } = this;
    crucible.scale.setScalar(lerp(grow, 1, lifted));
    // It is tipped just as far as it takes for what is left to run out.
    const left = 1 - span(p, 0.426, 0.588);
    crucible.rotation.z = melt.tip(left) * smoother(span(p, 0.362, 0.418));
    crucible.position.set(0, 0, 0);
    const lip = foundry.spout(this.lip);
    const out = (this.fit(HEIGHT(p), WIDTH(p)) / 2 + 1.6) / Math.cos(Math.min(TIP(p), 1.05));
    crucible.position.set((s.land.x + 0.4 - lip.x) * lifted, LIFT(p) + out * smooth(span(p, 0.45, 0.545)), s.land.z * lifted);
    foundry.spout(lip);

    // The torch comes in from the upper left. What is nearest the flame goes first.
    hot.uHeat.value = smooth(span(p, 0.19, 0.28)) * (1 - 0.12 * smooth(span(p, 0.33, 0.4)));
    hot.uFire.value = pulse(p, 0.178, 0.2, 0.318, 0.342);
    hot.uDark.value = dark;
    s.a.copy(hot.uSpot.value);
    s.a.x += 0.045 * Math.sin(t * 0.9);
    s.a.z += 0.04 * Math.sin(t * 1.3 + 1);
    s.a.multiplyScalar(grow);
    s.b.copy(stage.camera.position).applyMatrix4(s.m.copy(holder.matrixWorld).invert());
    foundry.aim(s.a, s.c.set(-0.58, 0.8, -0.3).setLength(0.98 * grow), pulse(p, 0.145, 0.19, 0.325, 0.36), hot.uFire.value, s.b, hot.uFrom.value);
    foundry.torch.scale.setScalar(0.8 * grow);
    hot.uFrom.value.divideScalar(grow);
    melt.update(crucible, stage.camera, span(p, 0.205, 0.322), p < 0.55 && !this.still ? left : 0);

    const starts = span(p, 0.408, 0.427), ends = span(p, 0.575, 0.594);
    const pouring = starts > 0 && ends < 1 && !this.still;
    foundry.liquid.visible = pouring;
    if (pouring) {
      const eye = stage.camera.position.z;
      const there = eye - s.a.copy(s.land).applyMatrix4(holder.matrixWorld).z;
      s.land.y -= 0.05;
      foundry.pour(lip, s.land, starts * starts, ends * ends, t, 0.06, (at) => clamp((eye - s.a.copy(at).applyMatrix4(holder.matrixWorld).z) / there, 0.05, 1));
    }

    const { look } = mold;
    look.uOpen.value = smooth(span(p, 0.335, 0.41)) * (1 - smooth(span(p, 0.68, 0.735)));
    look.uFront.value = p < 0.427 ? -1 : FRONT(p);
    look.uFull.value = 1 - smooth(span(p, 0.648, 0.654));
    look.uHeat.value = 1 - 0.1 * smooth(span(p, 0.59, 0.64));
    look.uMoon.value = dark;
    mold.mesh.visible = look.uOpen.value > 0 && !this.still;
    if (mold.mesh.visible) mold.see(stage.camera.position);

    // The torch, the sparks and the glow in the air, which goes along with the front of the gold.
    const wide = crucible.scale.x;
    s.a.copy(crucible.position).setY(crucible.position.y - 0.6 * wide);
    s.b.copy(s.a).applyMatrix4(holder.matrixWorld);
    foundry.glow(1, s.b, 0.9 * wide, 2.3 * wide, hot.uHeat.value * 0.34 * (1 - smooth(span(p, 0.5, 0.56))) * dark);
    const size = stage.renderer.getPixelRatio() * stage.height * 0.085;
    if (p > 0.42 && p < 0.72) {
      mold.at(clamp(FRONT(p) - 0.12), s.at);
      s.a.copy(s.at).applyMatrix4(table.matrix).applyMatrix4(holder.matrixWorld);
      foundry.glow(0, s.a, 0.1, 1.5, dark * 0.62 * smooth(span(p, 0.427, 0.45)) * (1 - smooth(span(p, 0.64, 0.7))) * (0.94 + 0.06 * Math.sin(t * 9)));
      s.land.y += 0.05;
      foundry.spray(s.land, pouring && starts >= 1 ? 0.5 * (1 - ends) : 0, 0.42, size * 0.8);
    } else {
      foundry.glow(0, s.b, 0, 1, 0);
      foundry.spray(s.a.copy(hot.uSpot.value).multiplyScalar(grow), pulse(p, 0.22, 0.25, 0.305, 0.33) * 0.14, 0.7 * grow, size * grow * 0.55);
    }
  }

  /** The big diamond goes up first and is the star the others turn round. At dawn it is the last to go. */
  private brightest(p: number, t: number, dark: number) {
    const { flock, polestar, s, tall } = this;
    const leave = smoother(span(p, 0.03, 0.135));
    const fade = smooth(span(p, 0.85, 0.9));
    flock.big.visible = fade < 1 && !this.still;
    polestar.visible = flock.big.visible && dark > 0.01;
    if (!flock.big.visible) return;
    const { pole } = this;
    this.spot(pole.x, pole.y, -1.2, s.b);
    s.a.copy(flock.bed.position).lerp(s.b, leave);
    s.a.y += Math.sin(Math.PI * leave) * 0.2;
    const size = lerp(flock.heart, lerp(0.085, 0.075, tall), leave) * (1 - fade);
    flock.hold(s.a, flock.face(t * 0.35 - this.whirl.left + leave * 5, s.q), size);
    polestar.position.copy(s.a).setZ(s.a.z + size * 1.4);
    polestar.scale.setScalar(lerp(0.9, 0.62, tall) * (0.94 + 0.06 * Math.sin(t * 1.7)));
    polestar.material.uniforms.uPower.value = dark * leave * (1 - fade);
  }

  dispose() {
    this.gone = true;
    this.turn?.kill();
    this.flock.dispose();
    this.word?.parts.palette.dispose();
    this.word?.mold.dispose();
    this.melt.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}
