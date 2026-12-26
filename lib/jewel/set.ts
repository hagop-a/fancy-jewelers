import * as THREE from "three";
import { lerp } from "./math";
import type { Metal } from "./metals";
import type { Piece, Pose } from "./pieces";
import { SoftShadow } from "./shadow";
import { distanceFor, Stage } from "./stage";
import { blendMetal, metalColor, studioTilt } from "./studio";

/** One piece on its surface, lit and framed. Used for product photos and the live viewer. */
export class PieceSet {
  readonly pivot = new THREE.Group();
  private readonly shadow: SoftShadow;
  private readonly look = new THREE.Vector3();
  private readonly corner = new THREE.Vector3();
  /** The part of the piece that can be seen, in its own space. */
  private readonly bounds: THREE.Box3;

  constructor(
    readonly stage: Stage,
    readonly piece: Piece,
  ) {
    const floor = piece.ground === "floor";
    this.shadow = new SoftShadow({
      width: 6.4,
      height: 6.4,
      range: floor ? 1.5 : 3.2,
      blur: floor ? 0.42 : 0.3,
      opacity: floor ? 0.62 : 0.4,
    });
    const { mesh } = this.shadow;
    if (floor) {
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = piece.at;
    }
    for (const gem of piece.gems) gem.uniforms.uTilt.value = studioTilt(piece.ground);
    this.bounds = new THREE.Box3().setFromObject(piece.object);
    this.bounds.max.y = Math.min(this.bounds.max.y, piece.front.focus + piece.front.height / 2);
    this.pivot.add(piece.object);
  }

  /** Has its shaders made in the background. Otherwise the whole page waits for them the first time it is drawn. */
  async ready() {
    const { renderer, scene, camera } = this.stage;
    // They depend on there being lights, though not on which.
    if (!scene.environment) this.stage.light(this.piece.ground);
    await Promise.all([this.pivot, this.shadow.mesh].map((part) => renderer.compileAsync(part, camera, scene)));
  }

  /** Puts it under the lights, to be drawn from now on. */
  place() {
    this.stage.light(this.piece.ground);
    this.stage.scene.add(this.pivot, this.shadow.mesh);
  }

  remove() {
    this.stage.scene.remove(this.pivot, this.shadow.mesh);
  }

  /** Points the camera. `turn` and `lift` are added to the pose, for dragging. */
  frame(pose: Pose, turn = 0, lift = 0, zoom = 1) {
    const { stage, piece } = this;
    const wall = piece.ground === "wall";
    const height = Math.max(pose.height, (piece.width * (pose.height / piece.front.height)) / stage.camera.aspect) * zoom;
    const distance = distanceFor(height);
    this.pivot.rotation.set(wall ? pose.lift + lift : 0, pose.turn + turn, 0);
    const raise = wall ? 0 : pose.lift + lift;
    this.look.set(0, pose.focus, 0);
    if (wall) {
      this.look.applyEuler(this.pivot.rotation);
      this.stepBack();
    }
    stage.camera.position.set(this.look.x, this.look.y + Math.sin(raise) * distance, this.look.z + Math.cos(raise) * distance);
    stage.camera.lookAt(this.look);
  }

  /**
   * Turning would push one side of a piece through the wall behind it, so the wall
   * moves back to make room. Light comes from the upper left: the further away the
   * wall, the further down and to the right the shadow falls.
   */
  private stepBack() {
    const { min, max } = this.bounds;
    let deepest = Infinity;
    for (let i = 0; i < 8; i++) {
      this.corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyEuler(this.pivot.rotation);
      deepest = Math.min(deepest, this.corner.z);
    }
    const wall = Math.min(this.piece.at, deepest - 0.03);
    const away = this.piece.at - wall;
    this.shadow.mesh.position.set(0.07 + away * 0.22, -0.1 - away * 0.3, wall);
  }

  blend(from: Pose, to: Pose, t: number): Pose {
    return {
      turn: lerp(from.turn, to.turn, t),
      lift: lerp(from.lift, to.lift, t),
      height: lerp(from.height, to.height, t),
      focus: lerp(from.focus, to.focus, t),
    };
  }

  /** Eases every part toward an alloy. Returns true while the colour is still moving. */
  recolor(metal: Metal, amount: number) {
    let moving = false;
    for (const m of this.piece.metals) moving = blendMetal(m, metal, amount) || moving;
    const target = metalColor(metal);
    for (const c of this.piece.settings) c.lerp(target, amount);
    return moving;
  }

  render() {
    this.shadow.render(this.stage.renderer, this.stage.scene);
    this.stage.render();
  }

  dispose() {
    this.remove();
    this.piece.dispose();
    this.shadow.dispose();
  }
}
