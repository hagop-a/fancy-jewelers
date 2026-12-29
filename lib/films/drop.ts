import * as THREE from "three";
import { Grid, writeWire } from "@/lib/jewel/grid";
import { clamp, lerp, smooth, span, TAU } from "@/lib/jewel/math";
import { createMetal } from "@/lib/jewel/studio";
import { EMBER, type Clock } from "./foundry";
import { patch } from "./reveal";

/** Rings along it, and points round each of them. The first of them make the ball, when a thread is leaving it. */
const RINGS = 288, SIDES = 56, ROUND = 96;

/** The greater of two numbers, rounded off where they are within `k` of each other. */
const both = (a: number, b: number, k: number) => {
  if (k <= 0) return Math.max(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
};

/** How thick the bar is at a place along it, squared, while there is a ball this big at each end. `c` is how far out those are. */
function square(x: number, c: number, ball: number, thick: number) {
  const b2 = ball * ball, far = Math.abs(x);
  let high = both(b2 - (x - c) ** 2, b2 - (x + c) ** 2, b2 * 0.7);
  if (far < c) {
    // The bar runs into each ball in a neck, and just before that it thins.
    const before = c - ball - far;
    const swell = clamp((ball - thick) / thick);
    const wave = before > 0 ? 1 - 0.3 * swell * Math.exp(-before / (2.6 * thick)) * Math.cos(before / (1.15 * thick)) : 1;
    high = both(high, (thick * wave) ** 2, 0.55 * (b2 - thick * thick));
  }
  return high;
}

/** How far out the end of it is. */
function reach(c: number, ball: number, thick: number) {
  let low = c, high = c + ball * 1.5;
  for (let i = 0; i < 18; i++) {
    const mid = (low + high) / 2;
    if (square(mid, c, ball, thick) > 0) low = mid;
    else high = mid;
  }
  return low;
}

/** How much gold that comes to. */
function volume(c: number, ball: number, thick: number) {
  const end = reach(c, ball, thick), steps = 72;
  let sum = 0, last = 0;
  for (let i = 1; i <= steps; i++) {
    const x = end * Math.sin((i / steps) * (Math.PI / 2));
    sum += Math.max(0, square((x + last) / 2, c, ball, thick)) * (x - last);
    last = x;
  }
  return TAU * sum;
}

export const ballOf = (radius: number) => (4 / 3) * Math.PI * radius ** 3;
export const barOf = (half: number, thick: number) => TAU * thick * thick * (half - thick) + ballOf(thick);

/**
 * What liquid gold mirrors out in the dark: a big soft light overhead, a window in four panes, a tall lamp, and the diamonds going
 * round it.
 */
const SPACE = /* glsl */ `
  uniform vec3 uMiddle, uUp, uAcross, uDisc;
  float dice2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 space(vec3 p, vec3 d) {
    vec3 c = mix(vec3(0.03, 0.028, 0.036), vec3(0.3, 0.3, 0.32), smoothstep(-0.25, 0.75, d.y));
    c = mix(c, vec3(0.26, 0.2, 0.15), smoothstep(-0.5, -0.95, d.y));
    c += vec3(0.72, 0.7, 0.68) * smoothstep(0.5, 0.9, dot(d, vec3(0.14, 0.87, 0.47)));
    c *= mix(1.0, 0.4, smoothstep(0.55, 0.95, -d.x));
    const vec3 to_ = vec3(-0.436, 0.563, 0.702);
    vec2 pane = vec2(dot(d, vec3(0.85, 0.0, 0.528)), dot(d, vec3(0.297, 0.826, -0.478))) / max(dot(d, to_), 0.05);
    vec2 in_ = smoothstep(vec2(0.36, 0.44), vec2(0.31, 0.39), abs(pane)) * smoothstep(vec2(0.014), vec2(0.03), abs(pane));
    c = mix(c, vec3(1.9, 1.88, 1.8), in_.x * in_.y * step(0.05, dot(d, to_)));
    float lamp = smoothstep(0.12, 0.07, abs(d.x - 0.72)) * smoothstep(0.7, 0.5, abs(d.y - 0.02)) * step(0.0, d.z);
    c = mix(c, vec3(1.35, 1.24, 1.08), lamp);
    // The diamonds go round in one plane, the near ones faster.
    float away = -dot(p - uMiddle, uUp) / dot(d, uUp);
    if (away > 0.0) {
      vec3 h = p + d * away - uMiddle;
      float r = length(h), row = floor(r * 17.0) + 0.5, many = floor(row * 6.2832);
      float a = atan(dot(h, uAcross), dot(h, cross(uAcross, uUp))) + uDisc.z / (0.3 + row / 17.0);
      vec2 cell = vec2(fract(a / 6.2832) * many, r * 17.0), id = vec2(floor(cell.x), row);
      float seed = dice2(id);
      float speck = smoothstep(0.3, 0.06, length(fract(cell) - 0.5 - 0.3 * (vec2(seed, dice2(id + 7.0)) - 0.5))) * step(0.42, seed);
      c += vec3(0.86, 0.93, 1.0) * (0.05 + speck * mix(0.3, 2.2, pow(dice2(id + 3.0), 3.0))) * smoothstep(uDisc.x * 0.94, uDisc.x * 1.06, r) * smoothstep(uDisc.y, uDisc.y * 0.6, r);
    }
    return c;
  }
`;

type Spin = {
  ball: number; thick: number; feeds: number; laid: number; line: (ahead: number, to: THREE.Vector3) => THREE.Vector3;
  from: number; to: number; high: number; out: number; off: number; time: number;
};
const spot = new THREE.Vector3();

/**
 * Gold that melts with nothing touching it, so that all it does is pull itself together. It starts as a bar, ends up as a ball,
 * and goes off in a thread.
 */
export class Drop {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly look = {
    /** The plane the diamonds go round in: its middle, the way it faces, and a direction in it. */
    uMiddle: { value: new THREE.Vector3() },
    uUp: { value: new THREE.Vector3(0, 1, 0) },
    uAcross: { value: new THREE.Vector3(1, 0, 0) },
    /** Where the diamonds start and end, and how far round they have gone. */
    uDisc: { value: new THREE.Vector3(0.4, 1.5, 0) },
    /** How much its surface is moving. */
    uLoose: { value: 0.1 },
    /** How much light of its own it gives, where it is thick. */
    uGlow: { value: 0.2 },
  };
  private readonly grid = new Grid(RINGS, SIDES);
  private readonly points = Array.from({ length: RINGS }, () => new THREE.Vector3());
  private readonly wide = new Float32Array(RINGS);
  private readonly hot = new Float32Array(RINGS);
  private readonly heat = new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 2), 2);

  constructor(clock: Clock) {
    this.grid.geometry.setAttribute("heat", this.heat);
    const gold = createMetal("yellow", { roughness: 0.12 });
    patch(gold, "drop", (shader) => {
      Object.assign(shader.uniforms, this.look, { uClock: clock });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 heat;\nvarying vec2 vHeat;\nvarying vec3 vPlace;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHeat = heat;\nvPlace = (modelMatrix * vec4(position, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec2 vHeat;\nvarying vec3 vPlace;\nuniform float uClock, uLoose, uGlow;\n${SPACE}\n${EMBER}`)
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          float hot = clamp(vHeat.x, 0.0, 1.0);
          float fat = smoothstep(0.035, 0.12, vHeat.y);
          vec3 tint = diffuseColor.rgb;
          diffuseColor.rgb *= 1.0 - 0.94 * smoothstep(0.05, 0.6, hot);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
          // While it is melted it is never quite still.
          vec3 up_ = inverseTransformDirection(normal, viewMatrix);
          vec3 q_ = vPlace * mix(1.6, 1.0, fat);
          up_ = normalize(up_ + uLoose * hot * mix(0.35, 1.0, fat) * vec3(
            sin(q_.y * 9.3 + uClock * 1.5 + 1.6 * sin(q_.z * 6.1 - uClock * 1.1)),
            sin(q_.z * 8.1 - uClock * 1.3 + 1.7 * sin(q_.x * 5.7 + uClock * 0.9)),
            sin(q_.x * 8.9 + uClock * 1.7 + 1.5 * sin(q_.y * 6.7 - uClock))));
          normal = normalize(mat3(viewMatrix) * up_);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          if (hot > 0.0) {
            vec3 eye_ = normalize(cameraPosition - vPlace);
            float facing = clamp(dot(up_, eye_), 0.0, 1.0);
            // Once it has melted it is as good as a mirror. Up to then it only glows.
            float wet = smoothstep(0.55, 0.92, hot);
            vec3 deep_ = mix(tint, vec3(1.0, 0.62, 0.2), 0.36);
            totalEmissiveRadiance += space(vPlace, reflect(-eye_, up_)) * mix(deep_, vec3(1.0, 0.95, 0.85), pow(1.0 - facing, 5.0)) * wet;
            totalEmissiveRadiance += ember(hot * mix(0.6, 0.95, facing)) * mix(0.9, uGlow, wet * fat);
          }`,
        );
    });
    this.mesh = new THREE.Mesh(this.grid.geometry, gold);
    this.mesh.frustumCulled = false;
  }

  private commit() {
    const { grid, points, wide, hot, heat } = this;
    writeWire(grid, points, (t) => wide[Math.round(t * (RINGS - 1))]);
    const to = heat.array as Float32Array;
    for (let i = 0; i < RINGS; i++) {
      for (let j = 0; j < SIDES; j++) {
        to[(i * SIDES + j) * 2] = hot[i];
        to[(i * SIDES + j) * 2 + 1] = wide[i];
      }
    }
    heat.needsUpdate = true;
  }

  /**
   * A straight bar lying along x, melting from its ends. Each end rolls itself up into a ball that takes in more of the bar as it
   * comes, until the two of them meet and are one. `gone` is how far that has got, and `much` is how much gold there is.
   * `stretch` makes it longer than it wants to be, and `heat` is how hot the ends are, which reaches `spread` along the bar.
   */
  bar(half: number, thick: number, gone: number, much: number, { stretch = 1, heat = 0, spread = 0.2 } = {}) {
    const { points, wide, hot } = this;
    const c = Math.max(0, half - thick) * (1 - gone);
    // As big as they have to be for all of the gold to be somewhere.
    let low = thick, high = 1;
    for (let i = 0; i < 16; i++) {
      const mid = (low + high) / 2;
      if (volume(c, mid, thick) < much) low = mid;
      else high = mid;
    }
    const ball = gone > 0 ? (low + high) / 2 : thick;
    const end = reach(c, ball, thick), neck = c - ball * 0.75, slim = 1 / Math.sqrt(stretch);
    for (let i = 0; i < RINGS; i++) {
      const x = -end * Math.cos((i / (RINGS - 1)) * Math.PI);
      points[i].set(x * stretch, 0, 0);
      wide[i] = Math.max(1e-5, Math.sqrt(Math.max(0, square(x, c, ball, thick))) * slim);
      hot[i] = heat * Math.exp(-Math.max(0, neck - Math.abs(x)) / spread);
    }
    this.commit();
    return ball;
  }

  /**
   * A ball with a thread leaving it, which curls round as it goes out to a circle one unit from the middle. The angles are round
   * that circle: where the thread leaves the ball, and where its end is. `out` is how far the end of it has got, and `off`, once
   * the ball is used up, how much of the thread has gone. It turns into a line there that is `feeds` thick. `line` gives the
   * place that is so far ahead of where the line has got to, and `laid` is how much of it there is by now.
   */
  spin({ ball, thick, feeds, laid, line, from, to, high, out, off, time }: Spin) {
    const { points, wide, hot, far } = this;
    const sx = Math.sin(from), sz = Math.cos(from);
    // Where the ball turns into the neck. Near the end there is hardly more of a ball than there is thread.
    const there = ball > thick * 1.45;
    const joint = clamp(Math.max(0.6 * ball, thick + 0.28 * ball), 0, 0.97 * ball);
    const start = there ? Math.sqrt(ball * ball - joint * joint) : 0;
    const last = Math.PI - Math.asin(joint / ball);
    const first = there ? ROUND : 0;
    for (let i = 0; i < first; i++) {
      const a = (i / ROUND) * last;
      points[i].set(sx, 0, sz).multiplyScalar(-ball * Math.cos(a));
      wide[i] = Math.max(1e-5, ball * Math.sin(a));
    }
    // Once it has got there, the last points of it go on inside the line, so that there is no seam.
    const inside = laid > 0.004 ? 10 : 0, count = RINGS - first - inside;
    const measure = () => {
      for (let j = 0; j < count; j++) far[j] = j ? far[j - 1] + points[first + j].distanceTo(points[first + j - 1]) : 0;
      return far[count - 1];
    };
    for (let j = 0; j < count; j++) {
      const u = lerp(off, Math.max(out, off + 0.001), smooth(j / (count - 1)));
      const r = lerp(start, 1, 1 - Math.pow(1 - u, 1.8)), a = lerp(from, to, Math.pow(u, 1.5));
      points[first + j].set(r * Math.sin(a), high * smooth(u), r * Math.cos(a));
    }
    // The end of it settles into the way the line is about to go.
    const met = smooth(span(out, 0.75, 1)), whole = measure();
    for (let j = 0; j < count; j++) {
      const left = whole - far[j], by = met * (1 - smooth(span(left, 0, 0.34)));
      if (by > 0) points[first + j].lerp(line(left, spot), by);
    }
    const total = measure();
    const bead = lerp(thick * 2.5, feeds, smooth(span(out, 0.86, 1))) * smooth(span(total, 0, 0.12));
    const steep = there ? start / joint / Math.max(1e-3, joint - thick) : 0;
    for (let j = 0; j < count; j++) {
      const left = total - far[j];
      // It runs along in waves, and thickens to the line it is feeding.
      let w = thick * (1 + 0.07 * Math.sin(far[j] * 34 - time * 9) * smooth(span(far[j], 0.1, 0.4))) + (feeds - thick) * smooth(span(left, 0.3, 0)) * met;
      if (there) w += (joint - thick) * Math.exp(-steep * far[j]);
      else w *= Math.sqrt(1 - (1 - Math.min(1, far[j] / (1.6 * thick))) ** 2);
      wide[first + j] = Math.max(1e-5, w);
      if (inside) continue;
      // It is rounded off at the end, and a little thicker there.
      const near = Math.min(1, left / Math.max(bead, 1e-4));
      const tip = bead * bead - (left - bead) ** 2;
      wide[first + j] = Math.max(1e-5, Math.sqrt(Math.max(0, both(w * w * (1 - (1 - near) ** 2), tip, 0.5 * bead * bead * near))));
    }
    const deep = Math.min(0.08, laid * 0.9);
    for (let k = 1; k <= inside; k++) {
      line((-k / inside) * deep, points[first + count - 1 + k]);
      wide[first + count - 1 + k] = k === inside ? 1e-5 : feeds * lerp(1, 0.9, smooth(k / inside));
    }
    hot.fill(1);
    this.commit();
  }
  private readonly far = new Float32Array(RINGS);

  dispose() {
    this.grid.dispose();
  }
}
