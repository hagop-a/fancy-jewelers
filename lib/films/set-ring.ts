import * as THREE from "three";
import type { Cut } from "@/lib/jewel/cuts";
import type { Samples } from "@/lib/jewel/gem";
import { easeOut, smooth, span } from "@/lib/jewel/math";
import type { Metal } from "@/lib/jewel/metals";
import { Palette, stones } from "@/lib/jewel/parts";
import { FINISHED, RingModel, type RingState } from "@/lib/jewel/ring";
import { casts } from "@/lib/jewel/shadow";
import { blendMetal, metalColor } from "@/lib/jewel/studio";
import { condense, swell, type Shown } from "./reveal";

/** Seconds to take one stone out and put another in. */
const SWAP = 2.6;

/** The ring most of the animations end on, with its small stones, and the changing of its cut. */
export class SetRing {
  readonly group = new THREE.Group();
  readonly model: RingModel;
  /** How far the stones are out of the way for a change of cut: 0 when it is whole. */
  away = 0;
  private readonly palette: Palette;
  private small: THREE.InstancedMesh | null = null;
  private pending: Cut | null = null;
  private swap = 1;
  private readonly target = new THREE.Color();
  private readonly withSmall: boolean;

  /** `shown` lets the gold of it appear out of the air. `round` lets the band come out of a wire that is drawn round it. */
  constructor(options: { samples: Samples; still: boolean; small?: boolean; cut?: Cut; shown?: Shown; round?: Shown }) {
    this.withSmall = options.small ?? true;
    this.still = options.still;
    this.model = new RingModel({ shank: "diamond", samples: options.samples, cut: options.cut });
    this.palette = new Palette("yellow", options.samples);
    this.group.add(this.model.group);
    this.shown = options.shown;
    if (this.shown) for (const metal of this.model.metals) condense(metal, this.shown, new THREE.Vector4(0, 1, 0, 1.3));
    this.round = options.round;
    this.band = this.model.parts.band;
    if (this.round) swell(this.band.material as THREE.MeshStandardMaterial, this.round);
    this.sow();
  }
  private readonly still: boolean;
  private readonly shown?: Shown;
  private readonly round?: Shown;
  private readonly band: THREE.Mesh;

  /** The small stones, one for every seat on the model. */
  get melee() {
    return this.small;
  }

  /** Puts a small stone at every seat this cut has. */
  private sow() {
    if (!this.withSmall) return;
    if (this.small) {
      this.model.group.remove(this.small);
      this.small.geometry.dispose();
      this.small.dispose();
    }
    this.small = stones(this.palette, this.model.seats.map((seat, i) => ({ ...seat, roll: i * 0.7 })));
    this.model.group.add(this.small);
  }

  private shape(cut: Cut) {
    this.model.setCut(cut);
    this.sow();
  }

  /** Changes the cut. The old stone lifts out, the setting is made again, and the new one is set. */
  setCut(cut: Cut) {
    if (cut === (this.pending ?? this.model.cut)) return;
    if (this.still) return this.shape(cut);
    this.pending = cut;
    if (this.swap >= 1) this.swap = 0;
  }

  /** Eases every part of it toward an alloy. */
  recolor(metal: Metal, amount: number) {
    for (const m of [...this.model.metals, this.palette.metal]) blendMetal(m, metal, amount);
    this.target.copy(metalColor(metal));
    this.palette.setting.lerp(this.target, amount);
    this.model.gem.material.uniforms.uSetting.value.lerp(this.target, amount);
  }

  /** Brings the whole ring in from nothing. Only for the dark, where its far side showing through can't be seen. */
  fade(amount: number) {
    for (const metal of [...this.model.metals, this.palette.metal]) {
      metal.transparent = amount < 1;
      metal.opacity = amount;
    }
    this.palette.pave.uniforms.uFade.value = amount;
    this.palette.pave.transparent = amount < 1;
  }

  /** Turns the lights down on its stones, 0 to 1. The gold follows the scene's own light. */
  dim(dark: number) {
    this.model.gem.material.uniforms.uDark.value = dark;
    this.palette.pave.uniforms.uDark.value = dark;
  }

  /** `drop` brings the big stone down from `height` above its seat, 0 to 1. `show` fades it in. */
  update(state: Partial<RingState> = {}, dt = 0, drop = 1, height = 1.6, show = 1) {
    const now: RingState = { ...FINISHED, ...state };
    let lift = (1 - drop) * height;
    let fade = show;
    this.away = 0;
    if (this.swap < 1) {
      this.swap = Math.min(1, this.swap + dt / SWAP);
      const s = this.swap;
      if (s >= 0.46 && this.pending) {
        this.shape(this.pending);
        this.pending = null;
      }
      const least = (key: keyof RingState, out: [number, number], back: [number, number]) => {
        now[key] = Math.min(now[key], Math.max(1 - span(s, ...out), span(s, ...back)));
      };
      least("close", [0, 0.13], [0.88, 1]);
      least("pave", [0.06, 0.38], [0.62, 0.92]);
      least("seats", [0.3, 0.4], [0.56, 0.7]);
      least("setting", [0.3, 0.46], [0.46, 0.66]);
      this.away = s < 0.46 ? smooth(span(s, 0.1, 0.36)) : 1 - easeOut(span(s, 0.7, 0.9));
      lift += this.away * 1.5;
      fade *= s < 0.46 ? 1 - smooth(span(s, 0.28, 0.42)) : smooth(span(s, 0.62, 0.74));
    }
    const { model } = this;
    model.update(now);
    model.gem.position.set(0, model.seat + lift, 0);
    model.gem.rotation.set(0, lift * 0.9, 0);
    model.gem.scale.setScalar(model.stoneSize);
    const gem = model.gem.material;
    gem.uniforms.uFade.value = fade;
    gem.uniforms.uSet.value = 1 - Math.min(1, lift * 1.4);
    gem.transparent = fade < 1;
    model.gem.visible = fade > 0.002;
    this.palette.pave.uniforms.uArrive.value = now.pave;
    if (this.small) this.small.visible = now.pave > 0;
    if (this.round) {
      this.band.visible = this.round.value > 0.001;
      casts(this.band, this.round.value);
    }
    if (this.shown) {
      for (const part of model.group.children) {
        if (part === model.gem || part === this.small) continue;
        part.visible = this.shown.value > 0.001;
        casts(part, this.shown.value);
      }
    }
  }

  /** Holds the big stone somewhere else in the world, until the next update puts it back over the ring. */
  hold(at: THREE.Vector3, turn: THREE.Quaternion, size: number) {
    const { gem, group } = this.model;
    group.updateWorldMatrix(true, false);
    this.held.compose(at, turn, this.scale.setScalar(size)).premultiply(this.inverse.copy(group.matrixWorld).invert());
    this.held.decompose(gem.position, gem.quaternion, gem.scale);
  }
  private readonly held = new THREE.Matrix4();
  private readonly inverse = new THREE.Matrix4();
  private readonly scale = new THREE.Vector3();

  dispose() {
    this.small?.geometry.dispose();
    this.small?.dispose();
    this.palette.dispose();
    this.model.dispose();
  }
}
