import * as THREE from "three";
import type { Point2 } from "@/lib/jewel/cuts";
import { smooth, span } from "@/lib/jewel/math";
import type { Shape } from "@/lib/jewel/relief";
import { EMBER, type Clock } from "./foundry";

/** Pixels of the drawing to one cell of the map of it. */
const CELL = 2;
/** How far outside the shape the map goes on, in cells, so the light of the gold can spread over the page. */
const MARGIN = 64;

/** A pile that always has the smallest key on top. */
class Heap {
  private readonly items: number[] = [];
  constructor(private readonly key: Float32Array) {}

  push(item: number) {
    const { items, key } = this;
    let i = items.push(item) - 1;
    while (i) {
      const up = (i - 1) >> 1;
      if (key[items[up]] <= key[item]) break;
      items[i] = items[up];
      i = up;
    }
    items[i] = item;
  }

  pop() {
    const { items, key } = this;
    const top = items[0];
    const last = items.pop();
    if (last === undefined || !items.length) return top;
    let i = 0;
    for (;;) {
      let down = i * 2 + 1;
      if (down >= items.length) break;
      if (down + 1 < items.length && key[items[down + 1]] < key[items[down]]) down++;
      if (key[last] <= key[items[down]]) break;
      items[i] = items[down];
      i = down;
    }
    items[i] = last;
    return top;
  }

  get empty() {
    return !this.items.length;
  }
}

/** How deep it is, before any gold goes in. */
const DEEP = 0.12;

/**
 * A shape cut into the table, that fills with melted gold from one end. How the gold gets round it is worked out beforehand: the
 * front spreads at the same speed everywhere, only slower close to the sides, so it goes round corners, splits and meets up again.
 */
export class Mold {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Where the gold goes in. */
  readonly enter = new THREE.Vector3();
  readonly look = {
    /** How much of it has been cut out, from 0 to 1. */
    uOpen: { value: 0 },
    /** How far the gold has run, from 0 to 1. */
    uFront: { value: -1 },
    /** 1 while there is gold in it, 0 once it has been lifted out. */
    uFull: { value: 1 },
    uHeat: { value: 1 },
    /** How much light there is to see the empty mold by. */
    uMoon: { value: 1 },
    uEye: { value: new THREE.Vector3() },
  };
  private readonly map: THREE.DataTexture;
  /** The middle of the front as it goes along, for the camera and the light to follow. */
  private readonly trail: THREE.Vector3[] = [];

  /** `shape` is a drawing, and `scale` and `origin` turn its pixels into places. `backward` starts from the right, for Arabic and Hebrew. */
  constructor(shape: Shape, scale: number, origin: Point2, clock: Clock, backward = false) {
    const w = Math.floor(shape.width / CELL) + MARGIN * 2;
    const h = Math.floor(shape.height / CELL) + MARGIN * 2;
    const cell = scale * CELL;
    // Distance to the outline, in cells: positive in the shape.
    const inside = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = (x - MARGIN) * CELL, py = (y - MARGIN) * CELL;
        // Past the edge of the drawing, it is as far as from there to the edge, and then on.
        const off = Math.hypot(Math.max(0, -px, px - shape.width + 1), Math.max(0, -py, py - shape.height + 1));
        inside[y * w + x] = (shape.at(px, py) - off) / CELL;
      }
    }

    const at = (i: number) => new THREE.Vector3(((i % w) - MARGIN) * cell - origin[0] * scale, origin[1] * scale - (Math.floor(i / w) - MARGIN) * cell, 0);
    const start = this.mouth(inside, w, backward);
    this.enter.copy(at(start));
    const time = this.run(inside, w, start);

    // Where the front is as it goes, evened out.
    const bins = 48;
    const sum = Array.from({ length: bins }, () => new THREE.Vector3());
    for (let i = 0; i < time.length; i += 3) {
      if (inside[i] <= 1) continue;
      const bin = sum[Math.min(bins - 1, Math.floor(time[i] * bins))];
      const p = at(i);
      bin.x += p.x;
      bin.y += p.y;
      bin.z++;
    }
    for (let k = 0; k < bins; k++) {
      const p = new THREE.Vector3();
      for (let j = Math.max(0, k - 4); j <= Math.min(bins - 1, k + 4); j++) p.add(sum[j]);
      this.trail.push(p.z ? p.set(p.x / p.z, p.y / p.z, 0) : p.copy(this.trail[k - 1] ?? this.enter));
    }

    const data = new Uint16Array(w * h * 2);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, o = ((h - 1 - y) * w + x) * 2;
        data[o] = THREE.DataUtils.toHalfFloat(inside[i] * cell);
        data[o + 1] = THREE.DataUtils.toHalfFloat(time[i]);
      }
    }
    this.map = new THREE.DataTexture(data, w, h, THREE.RGFormat, THREE.HalfFloatType);
    this.map.minFilter = this.map.magFilter = THREE.LinearFilter;
    this.map.needsUpdate = true;

    const wide = w * cell, tall = h * cell;
    const left = -MARGIN * cell - origin[0] * scale - cell / 2, top = origin[1] * scale + MARGIN * cell + cell / 2;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(wide, tall).translate(left + wide / 2, top - tall / 2, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: {
          ...this.look,
          uMap: { value: this.map },
          uFit: { value: new THREE.Vector4(1 / wide, 1 / tall, -left / wide, 1 - top / tall) },
          uClock: clock,
        },
        vertexShader: "varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: /* glsl */ `
          varying vec3 vP;
          uniform sampler2D uMap;
          uniform vec4 uFit;
          uniform vec3 uEye;
          uniform float uOpen, uFront, uFull, uHeat, uMoon, uClock;
          ${EMBER}
          // Distance to the side, and when the gold gets there.
          vec2 read(vec2 p) { return texture2D(uMap, p * uFit.xy + uFit.zw).rg; }
          vec2 slope(vec2 p) {
            const float e = 0.012;
            return vec2(read(p + vec2(e, 0.0)).r - read(p - vec2(e, 0.0)).r, read(p + vec2(0.0, e)).r - read(p - vec2(0.0, e)).r) / (2.0 * e);
          }
          // It comes in as a low rounded tongue, and the rest rises behind that.
          float filled(vec2 m) {
            float age = uFront - m.y;
            float side = smoothstep(0.0, 0.03, m.x);
            return uFull * (0.4 * sqrt(clamp(age / 0.016, 0.0, 1.0)) * mix(0.6, 1.0, side) + 0.52 * smoothstep(0.0, 0.17, age));
          }
          float under(vec2 m) { return ${DEEP.toFixed(3)} * uOpen * (1.0 - filled(m)); }
          // Light that has got ahead of it, down the channel.
          float ahead(vec2 m) { return uFull * uHeat * exp(-max(0.0, m.y - uFront) * 24.0) * step(0.0, uFront); }
          const vec3 WARM = vec3(1.0, 0.36, 0.07);
          // What the gold mirrors: the night, and two long soft lights.
          vec3 sky(vec3 d) {
            vec2 q = d.xy / max(d.z, 0.2);
            float s = dot(q, vec2(0.36, 0.93));
            float lights = smoothstep(0.075, 0.02, abs(s - 0.42)) + 0.7 * smoothstep(0.03, 0.0, abs(s - 0.6)) + 0.5 * smoothstep(0.1, 0.0, abs(s - 0.1));
            return vec3(0.012, 0.014, 0.02) + vec3(1.0, 0.98, 0.95) * lights * smoothstep(0.1, 0.5, d.z);
          }

          void main() {
            vec2 m = read(vP.xy);
            vec3 color;
            float cover = 0.0;
            if (m.x <= 0.0) {
              // The page round it only catches the light.
              float lit = uFull * uHeat * uHeat * smoothstep(-0.05, 0.06, uFront - m.y);
              color = WARM * lit * (0.3 * exp(m.x / 0.035) + 0.13 * exp(m.x / 0.14)) * smoothstep(-0.42, -0.2, m.x);
              vec2 g = slope(vP.xy);
              color += vec3(0.5, 0.58, 0.72) * uMoon * uOpen * smoothstep(-0.007, 0.0, m.x) * (0.12 + 0.5 * max(0.0, dot(g, normalize(vec2(-0.4, 0.9)))));
            } else {
              // Look down into it, until there is a side in the way or whatever is at the bottom.
              vec3 way = vP - uEye;
              vec2 slide = way.xy / max(-way.z, 0.001);
              float fast = max(length(slide), 0.05);
              vec2 at = vP.xy;
              float down = 0.0;
              bool side = false;
              for (int i = 0; i < 18; i++) {
                float room = under(m) - down;
                if (room < 0.0012) break;
                float go = min(max(m.x, 0.003) / fast, room);
                at += slide * go;
                down += go;
                m = read(at);
                if (m.x < 0.001) { side = true; break; }
              }
              float age = uFront - m.y;
              float near = ahead(m);
              if (side) {
                vec2 g = slope(at);
                float moon = 0.16 + 0.84 * max(0.0, dot(g, normalize(vec2(0.35, -0.94))));
                color = vec3(0.1, 0.125, 0.18) * uMoon * moon;
                float above = max(0.0, under(m) - down);
                color += ember(uHeat) * 0.62 * near * exp(-above * 17.0);
              } else if (age > 0.0 && uFull > 0.0) {
                float edge = smoothstep(0.0, 0.05, m.x);
                float skin = smoothstep(0.55, 0.85, stir(vec3(at * 2.6, m.y * 5.0), uClock * 0.8)) * smoothstep(0.02, 0.2, age);
                float hot = uHeat * (mix(0.8, 1.0, edge) - 0.14 * skin);
                // It stands a little proud of the sides, slopes down to the front, and never lies quite still.
                const float e = 0.014;
                vec2 on = vec2(read(at + vec2(e, 0.0)).g - read(at - vec2(e, 0.0)).g, read(at + vec2(0.0, e)).g - read(at - vec2(0.0, e)).g);
                vec2 lean = -slope(at) * 0.95 * exp(-m.x / 0.022) + normalize(on + 1e-5) * 0.7 * exp(-age / 0.02);
                lean += 0.05 * vec2(sin(at.y * 11.0 + uClock * 1.7 + 1.4 * sin(at.x * 8.0 - uClock)), cos(at.x * 9.0 - uClock * 1.4 + 1.3 * sin(at.y * 7.0 + uClock * 0.8)));
                vec3 seen = reflect(normalize(vec3(at, -down) - uEye), normalize(vec3(lean, 1.0)));
                color = min(ember(hot) * 0.66 + sky(seen) * vec3(1.0, 0.8, 0.45) * 0.62, vec3(1.0));
              } else {
                color = vec3(0.014, 0.018, 0.03) * uMoon + ember(uHeat) * 0.5 * near;
              }
              cover = smoothstep(0.0, 0.16, uOpen);
              color *= cover;
            }
            gl_FragColor = cover > 0.0 ? vec4(linearToOutputTexel(vec4(color / cover, 1.0)).rgb * cover, cover) : vec4(color, 0.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  /** The cell to pour into: a wide place near the end. */
  private mouth(inside: Float32Array, w: number, backward: boolean) {
    let best = 0, score = -Infinity;
    for (let i = 0; i < inside.length; i++) {
      if (inside[i] < 3) continue;
      const along = backward ? w - (i % w) : i % w;
      const worth = inside[i] - along * 0.16;
      if (worth > score) [best, score] = [i, worth];
    }
    return best;
  }

  /** When the gold gets to every cell, from 0 to 1. Outside the shape it is the time of the nearest cell in it. */
  private run(inside: Float32Array, w: number, start: number) {
    const time = new Float32Array(inside.length).fill(Infinity);
    const known = new Uint8Array(inside.length);
    const heap = new Heap(time);
    time[start] = 0;
    heap.push(start);
    let last = 0;
    while (!heap.empty) {
      const i = heap.pop();
      if (known[i]) continue;
      known[i] = 1;
      last = time[i];
      for (const j of [i - 1, i + 1, i - w, i + w]) {
        if (known[j] || !(inside[j] > 0)) continue;
        const a = Math.min(time[j - 1], time[j + 1]), b = Math.min(time[j - w], time[j + w]);
        const slow = 1 / (0.3 + 0.7 * smooth(span(inside[j], 0, 9)));
        const gap = Math.abs(a - b);
        // From one side, or from two at once, which is what keeps the front round.
        const t = gap >= slow ? Math.min(a, b) + slow : (a + b + Math.sqrt(2 * slow * slow - gap * gap)) / 2;
        if (t < time[j]) {
          time[j] = t;
          heap.push(j);
        }
      }
    }
    // Out over the page, in rings.
    let ring: number[] = [];
    for (let i = 0; i < time.length; i++) {
      if (known[i]) {
        time[i] /= last || 1;
        ring.push(i);
      }
    }
    for (let k = 0; k < MARGIN && ring.length; k++) {
      const next: number[] = [];
      for (const i of ring) {
        const x = i % w;
        if (x === 0 || x === w - 1 || i < w || i >= time.length - w) continue;
        for (const j of [i - 1, i + 1, i - w, i + w]) {
          if (known[j]) continue;
          known[j] = 1;
          // The average of what is round it, so that light from two sides runs together.
          let sum = 0, n = 0;
          for (const q of [j - 1, j + 1, j - w, j + w, j - w - 1, j - w + 1, j + w - 1, j + w + 1]) {
            if (time[q] < Infinity) {
              sum += time[q];
              n++;
            }
          }
          time[j] = sum / n;
          next.push(j);
        }
      }
      ring = next;
    }
    for (let i = 0; i < time.length; i++) if (time[i] === Infinity) time[i] = 1;
    return time;
  }

  /** The middle of the front, once the gold has run this far. */
  at(front: number, to: THREE.Vector3) {
    const { trail } = this;
    const k = Math.min(trail.length - 1.001, Math.max(0, front * trail.length - 0.5));
    return to.lerpVectors(trail[Math.floor(k)], trail[Math.floor(k) + 1], k % 1);
  }

  /** Call once the camera and the mold are both in place. */
  see(camera: THREE.Vector3) {
    this.mesh.worldToLocal(this.look.uEye.value.copy(camera));
  }

  dispose() {
    this.map.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
