// Loads a Landmark exported from Sculta (models/src/*.sculta → public/models/*.glb).
// Sculta models in metres; `scale` turns that into scene units. Each mesh's material is swapped for the page's
// own material of the same slot name, so the palette and weather keep driving the colours. Nodes named
// `anchor_*` are glow markers: their positions are returned (in the landmark's local space) and the meshes dropped.
import * as THREE from "three";

export type Landmark = { group: THREE.Group; anchors: Record<string, THREE.Vector3> };

export async function loadLandmark(url: string, scale: number, slots: Record<string, THREE.Material>): Promise<Landmark> {
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene;
  root.scale.setScalar(scale);
  root.updateMatrixWorld(true);

  const anchors: Record<string, THREE.Vector3> = {};
  const drop: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.name.startsWith("anchor_")) {
      anchors[o.name.slice("anchor_".length)] = o.getWorldPosition(new THREE.Vector3());
      drop.push(o);
      return;
    }
    if (!(o instanceof THREE.Mesh)) return;
    const slot = slots[(o.material as THREE.Material).name];
    if (!slot) console.warn(`${url}: no material for slot "${(o.material as THREE.Material).name}"`);
    else {
      (o.material as THREE.Material).dispose();
      o.material = slot;
    }
  });
  drop.forEach((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
    o.removeFromParent();
  });

  const group = new THREE.Group();
  group.add(root);
  return { group, anchors };
}
