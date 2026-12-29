import * as THREE from "three";
import { lerp, smooth, smoother, span, track } from "@/lib/jewel/math";
import { FINISHED } from "@/lib/jewel/ring";
import { SoftShadow } from "@/lib/jewel/shadow";
import { films } from ".";
import { Flower, FOOT, PETALS } from "./flower";
import { BaseScene } from "./scene";

const HEIGHT = track([[0, 3.7], [0.04, 3.7], [0.14, 1.9], [0.2, 2.1], [0.32, 2.7], [0.5, 2.5], [0.6, 2.2], [0.72, 3.5], [0.8, 3.75], [1, 3.75]]);
const WIDTH = track([[0, 1.5], [0.04, 1.5], [0.14, 1.35], [0.2, 1.9], [0.32, 2.5], [0.5, 2.5], [0.6, 2.4], [0.72, 2.6], [0.8, 2.75], [1, 2.75]]);
const FOCUS = track([[0, 1.5], [0.14, 1.5], [0.2, 1.42], [0.32, 1.2], [0.5, 1.18], [0.62, 1.3], [0.76, 0.42], [1, 0.42]]);
/** Tips toward us to be seen from above, then sits back up. */
const TIP = track([[0, 0], [0.04, 0], [0.14, 0.2], [0.24, 0.62], [0.36, 1.12], [0.5, 1.16], [0.62, 0.76], [0.74, 0.32], [0.9, 0.56], [1, 0.56]]);
const TURN = track([[0, 0], [0.14, 0], [0.36, 1.1], [0.5, 1.7], [0.62, 1.3], [0.74, 0], [0.92, -0.62], [1, -0.62]]);

/** A gold flower that opens, and whose stem becomes the ring it is worn on. */
export class Bloom extends BaseScene {
  protected readonly steps = films.bloom.steps;
  private readonly flower = new Flower();
  private readonly shadow: SoftShadow;
  private readonly s = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), look: new THREE.Vector3() };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, flower } = this;
    stage.light("floor");
    this.metals = flower.metals;
    this.settings = flower.settings;
    this.shadow = new SoftShadow({ width: 11, height: 8, range: 3.4, blur: 0.5, opacity: 0.42 });
    stage.scene.add(flower.group, this.shadow.mesh);
    this.done();
  }

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    this.s.a.set(0, this.before > 0.7 ? 0.5 : FOOT + 0.35, 0).applyMatrix4(this.flower.group.matrixWorld);
    return this.near(x, y, this.s.a, this.before > 0.7 ? 1.4 : lerp(0.5, 0.95, span(this.before, 0.1, 0.3)));
  }

  protected draw(p: number) {
    const { stage, flower, s, pointer, tall } = this;
    const { group: holder, heart } = flower;
    const { camera } = stage;
    const t = this.still ? 0 : this.time;

    // At the top of the page it leans in over the headline, growing out of the line underneath it.
    const opening = 1 - smooth(span(p, 0.03, 0.115));
    const curl = smoother(span(p, 0.62, 0.8));
    // It follows the pointer, and the line under the headline stays level.
    const lean = (lerp(0.36, 0.62, tall) + Math.sin(t * 0.7) * 0.025 - pointer.x * 0.09) * opening;
    flower.bendStem(opening, lean, curl);

    const loose = 1 - opening;
    const sway = Math.sin(t * 0.45) * 0.1 * loose;
    holder.rotation.set(TIP(p) + pointer.y * 0.12 * loose, TURN(p) + sway + pointer.x * 0.2 * loose - this.whirl.left, lean, "XZY");
    holder.position.set(0, 0, 0);
    holder.updateMatrixWorld(true);

    // Camera.
    const height = Math.max(HEIGHT(p), WIDTH(p) / camera.aspect, lerp(0, 3.7, opening));
    s.look.set(0, FOCUS(p), 0).applyMatrix4(holder.matrixWorld);
    if (opening > 0) {
      // Puts the upright part of the stem just past the end of the headline, and its foot on the line at 66%.
      const half = height / 2;
      const upright = s.a.copy(flower.path[flower.corner.up]).applyMatrix4(holder.matrixWorld);
      const foot = s.b.copy(flower.path[flower.corner.low]).applyMatrix4(holder.matrixWorld);
      s.c.set(upright.x - lerp(0.86, 0.9, tall) * half * camera.aspect, foot.y + 0.32 * half, 0);
      s.look.lerp(s.c, opening);
    }
    this.shoot(s.look, height);
    // The last words are the tallest, so on a phone it moves up to make room.
    this.aside(1 - opening, 2.56);
    camera.updateMatrixWorld();

    // Petals open from the outside in.
    const room = smoother(span(p, 0.47, 0.565));
    flower.petals.forEach((part, i) => {
      const inner = 1 - i / PETALS;
      // The ones in the middle wait to open all the way until the big stone needs the room.
      const wide = 1 - 0.36 * inner * (1 - room);
      const o = smoother(span(p, 0.115 + 0.13 * inner, 0.215 + 0.15 * inner)) * wide * (0.985 + 0.015 * Math.sin(t * 0.8 + i)) + 0.02 * Math.sin(t * 0.6 + i * 2) * opening;
      flower.shape(part, o);
    });
    const loosen = smoother(span(p, 0.09, 0.2));
    for (const part of flower.sepals) flower.shape(part, loosen);
    const unfold = smoother(span(p, 0.735, 0.86));
    for (const leaf of flower.leaves) flower.placeLeaf(leaf, leaf.way > 0 ? Math.max(0.8 * (1 - curl), unfold) : unfold, curl);

    // Small diamonds, from the middle outward. The ones on the leaves come last.
    const { uniforms } = flower.palette.pave;
    uniforms.uArrive.value = 1;
    flower.setGems(span(p, 0.365, 0.5), span(p, 0.8, 0.9));

    // Its heart: gold threads, and the big diamond coming down among them.
    const threads = smoother(span(p, 0.3, 0.4));
    flower.setStamens(threads, t);
    const down = smoother(span(p, 0.5, 0.592));
    heart.update({ ...FINISHED, setting: span(p, 0.4, 0.5), close: span(p, 0.588, 0.625) });
    heart.group.visible = p > 0.3;
    heart.group.position.y = 0.08;
    heart.gem.visible = down > 0;
    heart.gem.position.set(0, heart.seat + (1 - down) * 1.5, 0);
    heart.gem.rotation.y = (1 - down) * 2.4;
    heart.gem.scale.setScalar(heart.stoneSize);
    heart.gem.material.uniforms.uSet.value = down;
    heart.gem.material.uniforms.uFade.value = smooth(span(down, 0, 0.2));
    heart.gem.material.transparent = down < 0.2;

    // The paper is always straight behind it, however it is held.
    s.a.set(0.16, -0.34, -1.75).add(s.look);
    this.shadow.mesh.position.copy(s.a);
    this.shadow.render(stage.renderer, stage.scene);
  }

  dispose() {
    this.flower.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}
