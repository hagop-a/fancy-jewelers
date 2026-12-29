import * as THREE from "three";
import { Grid, writeWire } from "@/lib/jewel/grid";
import { clamp, easeOut, lerp, pulse, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { stones, type Placement } from "@/lib/jewel/parts";
import { v } from "@/lib/jewel/pieces";
import { SoftShadow } from "@/lib/jewel/shadow";
import { createMetal, studioTilt } from "@/lib/jewel/studio";
import { story } from ".";
import { bent, FANCY, Pen, shopfront } from "./pen";
import { advance, cedar, curl, detroit, EYE, maple, YEARS } from "./places";
import { patch } from "./reveal";
import { chance } from "./scene";
import { SKY, Skyline, swing, THIN, type Moment } from "./skyline";

/** Where each drawing starts along the wire, and where the wire ends. On the widest screen the last one is gone when the next is in place. */
const CEDAR = 7.1, MAPLE = 13.8, DETROIT = 19.7, OFFICE = 28.7, SHOP = 35.4, END = 41;
/** The middle of each of them. */
const MIDDLE = { cedar: CEDAR + 1.38, maple: MAPLE + 1.32, detroit: DETROIT + 2.45, office: OFFICE + 1.39, shop: SHOP + 1.4 };

const SIDES = 10;
/** Thickness of the wire. */
const WIRE = 0.023;
/** The drawings are this big next to the city they lead to. The wire is as thick as the bar is where it starts. */
const SCALE = THIN / WIRE;
/** Where along the riverfront the wire turns into a bar of gold, and where that is as broad as it gets. */
const JOINT = -3.4, FULL = -2.6;
/** A place along the wire, as a place along the riverfront. */
const along = (x: number) => JOINT + (x - END) * SCALE;

/** Where the diamonds from the old windows go at the new shop: round the name, along the awning and the roof, by the door, and in the window. */
const SEATS: [number, number][] = [
  ...[0, 4, 10, 19, 27, 32, 39, 45, 48].map((i): [number, number] => [0.36 + FANCY[i][0] * 1.28, 1.86 + FANCY[i][1] * 1.28]),
  ...Array.from({ length: 8 }, (_, i): [number, number] => [lerp(2.7, 0.1, (i + 1) / 9), 1.08]),
  ...Array.from({ length: 10 }, (_, i): [number, number] => [lerp(0.44, 2.36, i / 9), 1.44]),
  [1.86, 0.44],
  ...Array.from({ length: 5 }, (_, i): [number, number] => [lerp(0.66, 1.36, i / 4), 0.26]),
];

/** The whole line, from under the headline to where the riverfront begins. */
function draw() {
  const pen = new Pen().from(-9, 0);
  const hero = curl(pen);
  const mark = (make: () => void) => {
    make();
    return pen.points.length - 1;
  };
  const to = (x: number, make: (pen: Pen, x: number) => void) => mark(() => (pen.begin(0).line(x, 0), make(pen, x)));
  const c = to(CEDAR, cedar), m = to(MAPLE, maple), d = to(DETROIT, detroit);
  const before = pen.gems.length;
  const o = to(OFFICE, advance);
  const windows = pen.gems.slice(before);
  const s = to(SHOP, shopfront);
  pen.begin(0).line(END, 0);
  const { points, far } = bent(pen);
  /** The place on the wire that is nearest to one in the drawing of the shop. */
  const nearest = ([x, y]: [number, number]) => {
    let best = o;
    const away = (i: number) => Math.hypot(points[i].x - SHOP - x, points[i].y - y);
    for (let i = o; i <= s; i++) if (away(i) < away(best)) best = i;
    return best;
  };
  return {
    points, far,
    /** The ones that stay where they are put. */
    gems: pen.gems.slice(0, before).map(({ at, size }) => ({ at: far[at], size })),
    /** One for every year, and where each of them ends up. They are set in the order the line gets there. */
    windows: windows.map(({ at, size, off }) => ({ at: far[at], size, place: points[at].clone().add(v(off[0], off[1], 0)) })),
    seats: SEATS.map(nearest).sort((a, b) => a - b).map((i) => far[i]),
    marks: { hero: far[hero], cedar: far[c], maple: far[m], detroit: far[d], office: far[o], shop: far[s], end: far[far.length - 1] },
  };
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

/** When the line leaves the last drawing for the river, and the camera with it. */
const ARRIVE = [0.703, 0.772] as const;
/** When the first of the diamonds leaves the old windows and when it gets to the new shop, and how long after that the last one does. */
const MOVE = [0.553, 0.592] as const;
const TRAIL = 0.026;
/** Where along the riverfront the diamond lets go of the line: on a computer, and on a phone. */
const LIFT = [1.12, 0.88] as const;

/** How much is in view from top to bottom while the drawings are made. */
const HEIGHT = track([[0, 3.4], [0.08, 3.3], [0.56, 3.3], [0.618, 3.4], [1, 3.4]]);
/** Wide enough for each drawing: on a phone, and on a computer for the words beside it too. */
const WIDTH = track([[0, 2.9], [0.18, 2.9], [0.225, 2.6], [0.31, 2.6], [0.355, 5.2], [0.445, 5.2], [0.49, 3], [0.68, 3.05], [1, 3.05]]);
const ROOM = track([[0, 4.6], [0.31, 4.6], [0.355, 8], [0.445, 8], [0.49, 4.6], [1, 4.6]]);
/** What is halfway up the screen. */
const FOCUS = track([[0, 1.05], [0.31, 1.02], [0.355, 0.95], [0.445, 0.95], [0.49, 1.02], [0.56, 1.02], [0.618, 1.12], [1, 1.12]]);

/** The top of each drawing, which stays clear of the header. */
const TOP = track([[0, 2.15], [0.18, 2.15], [0.225, 2.3], [0.31, 2.3], [0.355, 1.95], [0.445, 1.95], [0.49, 2.05], [0.56, 2.05], [0.618, 2.55], [1, 2.55]]);

/** The same for the city: on a computer, and on a phone. */
const CITY = track([[0.7, 1.9], [0.806, 1.72], [0.868, 1.8], [0.925, 3.1], [0.962, 3.9]]);
const CITY_TALL = track([[0.7, 2.3], [0.806, 2], [0.868, 2.1], [0.925, 4], [0.962, 6.5]]);
const HORIZON = track([[0.7, -0.6], [0.868, -0.52], [1, -0.5]]);
const HORIZON_TALL = track([[0.7, 0.02], [1, 0.02]]);

const NIGHT = track([[0.77, 0], [0.812, 1], [0.87, 1], [0.906, 0]]);
const CURVE = track([[0.87, 0], [0.888, 0.12], [0.932, 0.9], [0.949, 1]]);

/** How far along the riverfront the bar has got. */
const BAR = track([[0.722, JOINT], [0.768, -1.1], [0.803, 1.7], [0.868, 5.6]]);

/**
 * Sam's life in one gold wire, drawn out by a diamond. After the last place it has taken him, the wire broadens into a bar, Detroit
 * rises up along it, and that is the ring the diamond goes into.
 */
export class Story extends Skyline {
  protected readonly steps = story.steps;
  private readonly way = draw();
  private readonly grid: Grid;
  private readonly wire: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** Everything drawn in wire, brought to the size of the city. */
  private readonly drawings = new THREE.Group();
  private readonly look = { uHead: { value: 0 } };
  private readonly beads: THREE.InstancedMesh;
  private readonly places: Placement[];
  private readonly flights: { leave: number; land: number; path: THREE.CubicBezierCurve3; spin: THREE.Vector3 }[];
  private readonly under: SoftShadow;
  private readonly head: (p: number) => number;
  private readonly x: (p: number) => number;
  private readonly tallX: (p: number) => number;
  private readonly w = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), one: new THREE.Vector3(), at: new THREE.Vector3(),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(), m: new THREE.Matrix4(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { way, drawings } = this;
    const { points, far, marks } = way;

    this.grid = new Grid(points.length, SIDES);
    writeWire(this.grid, points, WIRE);
    const centre = new Float32Array(points.length * SIDES * 3);
    const reach = new Float32Array(points.length * SIDES);
    points.forEach((p, i) => {
      for (let j = 0; j < SIDES; j++) {
        p.toArray(centre, (i * SIDES + j) * 3);
        reach[i * SIDES + j] = far[i];
      }
    });
    this.grid.geometry.setAttribute("centre", new THREE.BufferAttribute(centre, 3));
    this.grid.geometry.setAttribute("along", new THREE.BufferAttribute(reach, 1));
    this.wire = new THREE.Mesh(this.grid.geometry, this.metalWire());
    this.wire.frustumCulled = false;
    this.metals.push(this.wire.material);

    this.places = [...way.gems, ...way.windows].map(({ size }) => ({ position: v(0, 0, 0), facing: v(0, 0.16, 1).normalize(), size }));
    this.beads = stones(this.palette, this.places, this.places.map(() => 0));
    this.beads.frustumCulled = false;

    drawings.scale.setScalar(SCALE);
    drawings.position.set(along(0), 1, 0);
    drawings.add(this.wire, this.beads);

    // The pen goes quickly between the drawings and takes its time over them.
    const starts = (x: number) => far[points.findIndex((p, i) => far[i] > marks.hero + 3 && p.x > x)];
    this.head = track([
      [0, marks.hero], [0.028, marks.hero], [0.072, starts(CEDAR) - 0.6], [0.088, starts(CEDAR) + 0.5], [0.158, marks.cedar], [0.188, marks.cedar + 0.4],
      [0.216, starts(MAPLE) + 0.5], [0.282, marks.maple], [0.312, marks.maple + 0.4], [0.342, starts(DETROIT) - 0.2], [0.43, marks.detroit], [0.452, marks.detroit + 0.4],
      [0.474, starts(OFFICE)], [0.547, marks.office], [0.584, marks.office + 0.3], [0.61, starts(SHOP)], [0.682, marks.shop], [0.698, marks.shop + 0.4], [0.7225, marks.end], [0.75, marks.end + 1],
    ]);
    const stops = (last: [number, number][]) => track([
      [0, 0], [0.036, 0], [0.094, along(MIDDLE.cedar)], [0.178, along(MIDDLE.cedar)], [0.225, along(MIDDLE.maple)], [0.304, along(MIDDLE.maple)], [0.355, along(MIDDLE.detroit)],
      [0.446, along(MIDDLE.detroit)], [0.492, along(MIDDLE.office)], [0.562, along(MIDDLE.office)], [0.618, along(MIDDLE.shop)], [0.698, along(MIDDLE.shop)], ...last,
    ].map(([p, x], i): [number, number] => [p, i < 2 ? along(0) : x]));
    this.x = stops([[0.76, -1.9], [0.802, 0.3], [0.852, 0], [1, 0]]);
    this.tallX = stops([[0.76, -1.75], [0.8, 0.68], [0.826, 0.68], [0.858, 0.42], [0.872, 0.4], [0.906, 0], [1, 0]]);

    // They are all at the new place before the line is, and show it the way.
    this.flights = way.windows.map(({ place }, i) => {
      const seat = this.on(way.seats[i], new THREE.Vector3());
      const r = (salt: number) => chance(i, salt);
      const wait = TRAIL * (0.7 * (i / YEARS) + 0.3 * r(1));
      return {
        leave: MOVE[0] + wait, land: MOVE[1] + wait,
        // Up out of the window, over, and down to where the line will be.
        path: new THREE.CubicBezierCurve3(
          place.clone().setZ(0.03), place.clone().add(v(0.5 + 0.9 * r(2), 0.15 + 0.6 * r(3), 0.4 + 0.6 * r(4))),
          seat.clone().add(v(-1.2 - 0.9 * r(5), 0.15 + 0.5 * r(6), 0.3 + 0.6 * r(7))), seat.clone().setZ(seat.z + WIRE * 1.1 + 0.02),
        ),
        spin: v(r(8) - 0.5, r(9) - 0.5, r(10) - 0.5).normalize(),
      };
    });

    this.under = new SoftShadow({ width: 5.6, height: 3.9, range: 0.96, blur: 0.12, opacity: 0.5, resolution: 768 });
    this.flat.push(drawings, this.under.mesh);
    this.stage.scene.add(drawings, this.under.mesh);
    this.done();
  }

  /** Gold wire that is there as far as the pen has got, and rounded off where it stops. */
  private metalWire() {
    const metal = createMetal("yellow", { roughness: 0.13 });
    patch(metal, "story", (shader) => {
      Object.assign(shader.uniforms, this.look);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 centre;\nattribute float along;\nuniform float uHead;")
        .replace(
          "#include <begin_vertex>",
          `float left = uHead - along;
          float blunt = clamp(1.0 - left / ${WIRE.toFixed(3)}, 0.0, 1.0);
          vec3 transformed = centre + (position - centre) * (left <= 0.0 ? 0.0 : sqrt(1.0 - blunt * blunt));`,
        );
    });
    return metal;
  }

  /** The point just before a distance along the wire. */
  private index(at: number) {
    const { far } = this.way;
    let low = 0, high = far.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (far[mid] <= at) low = mid;
      else high = mid;
    }
    return low;
  }

  /** The place a distance along the wire, among the drawings. */
  private on(at: number, to: THREE.Vector3) {
    const { points, far } = this.way;
    const i = this.index(at);
    return to.lerpVectors(points[i], points[i + 1], clamp((at - far[i]) / (far[i + 1] - far[i])));
  }

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    if (this.before > 0.94) return super.touches(x, y);
    const { gem } = this.heart;
    return this.near(x, y, gem.position, gem.scale.x);
  }

  protected draw(p: number) {
    const { tall, stage, look, wire } = this;
    const { aspect } = stage.camera;
    const { points } = this.way;
    const opening = 1 - smooth(span(p, 0.03, 0.09));
    const arrive = smoother(span(p, ...ARRIVE));
    const whole = smoother(span(p, 0.882, 0.96));

    // Camera. First it goes along with the pen, then along the river.
    // On a phone every drawing fits between the header and the words, however short the screen is.
    const room = clamp(1 - 354 / stage.height, 0.24, 0.56);
    const close = Math.max(HEIGHT(p), lerp(ROOM(p), WIDTH(p), tall) / aspect, (tall * TOP(p)) / room);
    const high = lerp(close, lerp(3.6, 4.2, tall), opening);
    // At the top of the page the wire is the line under the headline, 66% of the way down.
    const clear = 1 - (2 * lerp(84, 104, tall)) / stage.height - 0.26 * tall;
    const middle = Math.max(FOCUS(p), Math.min(TOP(p) - (clear * close) / 2, 0.35 * close));
    const level = lerp((-2 * middle) / close, -0.32, opening);
    const start = along(lerp(2.62 - ((high * aspect) / 2) * 0.9, 1.56, tall));
    const height = lerp(high * SCALE, lerp(CITY(p), CITY_TALL(p), tall), arrive);
    const x = lerp(lerp(this.x(p), this.tallX(p), tall), start, 1 - smoother(span(p, 0.03, 0.1)));

    // The wire, as far as it has got. Nothing is drawn that is a long way off to the left.
    const head = this.head(p);
    const half = (height * aspect) / 2;
    this.drawings.visible = p < 0.868 && !this.still;
    look.uHead.value = head;
    if (this.drawings.visible) {
      const left = x - half * 1.5 - 0.4;
      const first = points.findIndex((point) => along(point.x) > left);
      const last = Math.min(this.index(head) + 2, points.length - 1);
      this.grid.geometry.setDrawRange(Math.max(0, first) * SIDES * 6, first < 0 ? 0 : Math.max(0, last - first) * SIDES * 6);
      wire.visible = first >= 0;
      this.setBeads(p, head);
    }

    // Past the last drawing it broadens out, and the city comes up behind it.
    const bar = this.still ? 9 : BAR(p);
    this.holder.visible = bar > JOINT + 0.001;
    if (this.holder.visible) {
      const strung = easeOut(span(bar, -1.2, 0.3));
      this.build(this.still ? 1 : CURVE(p), {
        at: bar,
        block: (s) => easeOut(span(bar, s + 0.16, s + 1.15)),
        // The towers pull the chain up off the road between them.
        bridge: () => strung,
        from: JOINT - 0.02,
        to: bar,
        // By the time it bends it is as broad as it will be, all the way along.
        broad: (s) => Math.max(smoother(span(s, JOINT, FULL)) * smoother(span(bar - s, 0, 0.7)), smooth(span(bar, 3, 5))),
      });
    }

    const lean = 1 - smooth(span(p, 0.78, 0.826));
    const up = this.still ? 1 : smoother(span(p, 0.782, 0.862));
    this.show({
      dark: this.still ? 0 : NIGHT(p),
      lit: span(p, 0.782, 0.832),
      // The gold goes dark but for its windows, until the moon is up.
      studio: swing(this.still ? 1 : p, 0.784, 0.813, 0.852),
      whole,
      along: x,
      height,
      horizon: lerp(level, lerp(HORIZON(p), HORIZON_TALL(p), tall), arrive),
      beside: (1 - opening) * (1 - arrive) + whole,
      lean,
      made: span(p, 0.832, 0.906),
      closed: span(p, 0.954, 0.974),
      rise: up,
      down: smoother(span(p, 0.878, 0.959)),
      glade: 1 - smooth(span(p, 0.868, 0.884)),
      shade: smooth(span(p, 0.775, 0.8)),
    });

    // Close behind the wire there is a wall. Where the river starts, there isn't.
    const shade = 0.5 * (1 - smooth(span(p, 0.718, 0.773)));
    this.under.opacity = shade;
    this.under.mesh.visible = shade > 0.005 && !this.still;
    if (this.under.mesh.visible) {
      this.under.mesh.position.set(this.s.look.x + 0.04, this.s.look.y - 0.06, -0.2);
      this.under.render(stage.renderer, stage.scene, [this.halo, this.lights.glow, this.lights.water]);
    }
  }

  /** The diamond goes ahead of the line all the way. Then it rises up over the river, and the night does the rest. */
  protected carry(m: Moment, height: number) {
    const { rise: up } = m;
    super.carry({ ...m, rise: 1 }, height);
    const { gem } = this.heart;
    gem.visible = true;
    if (up >= 1) return;
    const p = this.progress;
    const { tall, w, drawings } = this;
    const t = this.time;
    const opening = 1 - smooth(span(p, 0.028, 0.066));
    // It starts off sitting in the middle of the curl.
    this.on(this.head(p), w.a);
    w.a.lerp(w.b.set(...EYE, 0.12), 1 - smoother(span(p, 0.024, 0.048)));
    w.a.z += 0.09;
    w.a.y += Math.sin(t * 0.8) * 0.02 * opening;
    w.a.multiplyScalar(SCALE).add(drawings.position);
    const bar = BAR(p);
    if (bar > JOINT) {
      const wide = smooth(span(bar, JOINT, FULL));
      // It slows down as it comes to the end of the city, and the bar goes on without it.
      const last = lerp(...LIFT, tall);
      w.a.set(bar < last - 0.5 ? bar : last - 0.5 * Math.exp((last - 0.5 - bar) / 0.5), 1 + 0.1 * wide, 0.09 * SCALE + 0.12 * wide);
    }
    // From the end of the line it swings up into the sky, in front of the towers until it is over the top of them.
    const back = smooth(span(up, 0.62, 1));
    gem.position.copy(this.sky(lerp(w.a.z, SKY, back), w.b)).lerp(w.a, 1 - up);
    gem.position.x += Math.sin(Math.PI * up) * 0.12;
    w.q.setFromAxisAngle(X, 0.62).multiply(w.r.setFromAxisAngle(Y, this.head(p) * 0.6 + bar * 1.6 + t * 0.4 - this.whirl.left));
    gem.quaternion.slerp(w.q, 1 - smooth(up));
    const size = lerp(0.13, lerp(0.35, 0.33, tall), opening) * SCALE;
    gem.scale.setScalar(lerp(size, gem.scale.x, up * up));
    gem.material.uniforms.uTilt.value = lerp(studioTilt("wall"), 0, up);
  }

  /** The diamonds along the drawings. The ones from the old windows get up and move. */
  private setBeads(p: number, head: number) {
    const { way, w, beads, places } = this;
    const t = this.time;
    const pop = (at: number) => {
      const k = span(head - at, 0.12, 0.9);
      return k > 0 ? 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2) : 0;
    };
    const put = (i: number, size: number) => {
      w.b.copy(places[i].facing);
      w.b.x += Math.sin(t * 0.9 + i * 1.7) * 0.16;
      w.b.y += Math.sin(t * 0.7 + i * 2.3) * 0.12;
      w.r.setFromUnitVectors(Y, w.b.normalize());
      w.q.multiply(w.r).multiply(w.r.setFromAxisAngle(Y, chance(i, 3) * TAU));
      beads.setMatrixAt(i, w.m.compose(w.a, w.q, w.one.setScalar(Math.max(1e-5, size))));
    };
    way.gems.forEach(({ at, size }, i) => {
      this.on(at, w.a);
      w.a.z += WIRE * 1.1 + size * 0.3;
      w.q.identity();
      put(i, size * pop(at));
    });
    const first = way.gems.length;
    way.windows.forEach(({ at, size }, i) => {
      const { leave, land, path, spin } = this.flights[i];
      const go = smoother(span(p, leave, land));
      path.getPoint(go, w.a);
      w.q.setFromAxisAngle(spin, Math.sin(Math.PI * go * 0.5) * TAU);
      put(first + i, lerp(size, 0.05, smooth(go)) * pop(at) * (1 + 0.25 * pulse(go, 0, 0.3, 0.6, 1)));
    });
    beads.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.under.dispose();
    super.dispose();
  }
}
