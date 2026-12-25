// Building blocks for the low-poly scenes: add a shape to a parent at a position, and join shapes to save draws.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Mat = THREE.MeshStandardMaterial;

export function add(p: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
export const box = (p: THREE.Object3D, mat: Mat, w: number, h: number, d: number, x = 0, y = 0, z = 0) =>
  add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
export const soft = (p: THREE.Object3D, mat: Mat, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.05) =>
  add(p, new RoundedBoxGeometry(w, h, d, 2, r), mat, x, y, z);
export const cyl = (p: THREE.Object3D, mat: Mat, r: number, h: number, x = 0, y = 0, z = 0, top = r, sides = 20) =>
  add(p, new THREE.CylinderGeometry(top, r, h, sides), mat, x, y, z);
export function group(p: THREE.Object3D, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}

// Join everything inside a group into one mesh per material: a scene can be a few hundred boxes, but a dozen draws.
export function bake(g: THREE.Group) {
  g.updateMatrixWorld(true);
  const toLocal = g.matrixWorld.clone().invert();
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const geo: THREE.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(toLocal.clone().multiply(o.matrixWorld));
    o.geometry.dispose();
    byMat.set(o.material, [...(byMat.get(o.material) ?? []), geo]);
  });
  g.clear();
  byMat.forEach((geos, mat) => {
    g.add(new THREE.Mesh(mergeGeometries(geos), mat));
    geos.forEach((geo) => geo.dispose());
  });
}
