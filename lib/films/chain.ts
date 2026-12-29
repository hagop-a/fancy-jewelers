import * as THREE from "three";
import { wire } from "@/lib/jewel/grid";
import { TAU } from "@/lib/jewel/math";
import { v } from "@/lib/jewel/pieces";
import { BOWL, WALL } from "./foundry";

/** How far apart the links are, for a chain made of links one unit across. */
export const PITCH = 0.105;
/** Half the thickness of the wire. */
export const WIRE = 0.025;
/** The wire of one link: an oval, twisted so that it can lie flat through its neighbours. */
export const LOOP = Array.from({ length: 44 }, (_, i) => {
  const a = (i / 44) * TAU;
  return v(Math.cos(a) * 0.1, Math.sin(a) * 0.071, Math.sin(a * 2) * 0.025);
});
/** What a fall needs to know: from the middle of a link to its end, to its side and through it, and the bowl. */
export const PARTS = { bowl: BOWL, wall: WALL, pitch: PITCH, reach: 0.125, wide: 0.096, thin: 0.033 };

/** A flat curb chain, each link lying through the next. */
export function curb(count: number, metal: THREE.Material) {
  const { geometry } = wire(LOOP, WIRE, metal, { sides: 12, closed: true });
  // Filed flat front and back, which is what makes it flash.
  const p = geometry.attributes.position as THREE.BufferAttribute, n = geometry.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    if (Math.abs(z) < PARTS.thin) continue;
    p.setZ(i, Math.sign(z) * PARTS.thin);
    n.setXYZ(i, n.getX(i) * 0.2, n.getY(i) * 0.2, Math.sign(z));
  }
  const mesh = new THREE.InstancedMesh(geometry, metal, count);
  mesh.frustumCulled = false;
  return mesh;
}

const m = new THREE.Matrix4();
const along = new THREE.Vector3(), across = new THREE.Vector3(), face = new THREE.Vector3();

/** Puts every link where it should be. `places` has six numbers for each: its middle, and the way its flat side faces. */
export function lay(chain: THREE.InstancedMesh, places: Float32Array, size: number, shown?: (i: number) => number) {
  const count = (chain.count = places.length / 6);
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - 1) * 6, b = Math.min(count - 1, i + 1) * 6, k = i * 6;
    along.set(places[b] - places[a], places[b + 1] - places[a + 1], places[b + 2] - places[a + 2]).normalize();
    face.set(places[k + 3], places[k + 4], places[k + 5]);
    face.addScaledVector(along, -face.dot(along)).normalize();
    across.crossVectors(face, along);
    m.makeBasis(along, across, face);
    const scale = Math.max(1e-4, size * (shown?.(i) ?? 1));
    m.scale(along.setScalar(scale)).setPosition(places[k], places[k + 1], places[k + 2]);
    chain.setMatrixAt(i, m);
  }
  chain.instanceMatrix.needsUpdate = true;
}
