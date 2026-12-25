// The Stack section's building site. Each floor is a layer of the stack (Infra, Data, API, Interface); the crane,
// with an engineer and a small robot at its foot, is "How I build".
//   - the crane lowers the floors into place, one by one, the first time the section scrolls into view
//   - the active part (hovered or tapped, here or in the skill lists) stands out and the rest fades
// Loaded lazily with three.js.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp01, cssColor, ease, useScene } from "./mount";
import { FLOORS, LAYER_LABEL, type FloorKey, type LayerKey } from "./layers";
import { useWeather } from "../weather/WeatherProvider";

const PARTS: LayerKey[] = [...FLOORS, "build"];
// one hue per part, so the floors can be told apart in every weather palette
const HUE: Record<LayerKey, string> = {
  infra: "#5b83c4",
  data: "#d99a3d",
  api: "#3fa7a0",
  ui: "#8d7be8",
  build: "#e0654f",
};

const FLOOR_H = 1.02;
const SITE_X = -0.55; // centre of the building
const CRANE = new THREE.Vector3(1.6, 0, -0.35);
const CRANE_H = 5.75;
const HOOK_REST = 0.75; // rope length when idle
const BUILD_SECONDS = 4.5; // shortest time the four floors take to go up, however fast the page is scrolled

type Mat = THREE.MeshStandardMaterial;
// plate: floor slabs and ground · main: the part's own colour · deep: its shade · pale: its tint · lit: glows at night
type Kit = Record<"plate" | "main" | "deep" | "pale" | "lit", Mat>;

function add(p: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
const box = (p: THREE.Object3D, mat: Mat, w: number, h: number, d: number, x = 0, y = 0, z = 0) =>
  add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const soft = (p: THREE.Object3D, mat: Mat, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.05) =>
  add(p, new RoundedBoxGeometry(w, h, d, 2, r), mat, x, y, z);
const cyl = (p: THREE.Object3D, mat: Mat, r: number, h: number, x = 0, y = 0, z = 0, top = r, sides = 20) =>
  add(p, new THREE.CylinderGeometry(top, r, h, sides), mat, x, y, z);
function group(p: THREE.Object3D, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}

// Join everything inside a group into one mesh per material: the site is a few hundred boxes, but a dozen draws.
function bake(g: THREE.Group) {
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

/* ── what stands on each floor ── */
const FIT_OUT: Record<FloorKey, (p: THREE.Group, k: Kit) => void> = {
  // shipping containers
  infra(p, k) {
    const container = (mat: Mat, x: number, y: number, z: number) => {
      box(p, mat, 0.86, 0.34, 0.38, x, y + 0.17, z);
      for (let i = -3; i <= 3; i++) box(p, k.deep, 0.025, 0.28, 0.4, x + i * 0.115, y + 0.17, z);
    };
    container(k.main, -0.5, 0, 0.3);
    container(k.pale, 0.46, 0, 0.3);
    container(k.pale, -0.46, 0, -0.3);
    container(k.main, 0.5, 0, -0.3);
    container(k.main, -0.05, 0.35, 0);
  },
  // database drums
  data(p, k) {
    [-0.72, 0, 0.72].forEach((x) => {
      for (let i = 0; i < 3; i++) {
        cyl(p, i === 2 ? k.main : k.pale, 0.31, 0.19, x, 0.11 + i * 0.23, 0.1, 0.31, 28);
        cyl(p, i === 2 ? k.pale : k.deep, 0.285, 0.04, x, 0.225 + i * 0.23, 0.1, 0.285, 28);
      }
    });
  },
  // a hub wired to four services
  api(p, k) {
    soft(p, k.main, 0.56, 0.42, 0.56, 0, 0.21, 0, 0.06);
    box(p, k.lit, 0.3, 0.03, 0.3, 0, 0.43, 0);
    [-0.86, 0.86].forEach((x) =>
      [-0.38, 0.38].forEach((z) => {
        soft(p, k.pale, 0.36, 0.27, 0.32, x, 0.135, z, 0.04);
        box(p, k.lit, 0.05, 0.05, 0.02, x, 0.17, z + 0.165);
        box(p, k.deep, Math.abs(x), 0.04, 0.05, x / 2, 0.06, z * 0.6);
        box(p, k.deep, 0.05, 0.04, Math.abs(z) * 0.4, x * 0.98, 0.06, z * 0.7);
      }),
    );
  },
  // a shopfront drawn like a browser window
  ui(p, k) {
    box(p, k.deep, 2.24, 0.88, 1.34, 0, 0.44, 0);
    const z = 0.68;
    box(p, k.main, 2.24, 0.15, 0.04, 0, 0.8, z);
    [0, 1, 2].forEach((i) => box(p, k.pale, 0.05, 0.05, 0.03, -1 + i * 0.09, 0.8, z + 0.02));
    box(p, k.lit, 0.86, 0.5, 0.03, -0.56, 0.36, z);
    box(p, k.main, 0.82, 0.1, 0.03, 0.5, 0.56, z);
    box(p, k.pale, 0.82, 0.08, 0.03, 0.5, 0.41, z);
    box(p, k.pale, 0.56, 0.08, 0.03, 0.37, 0.28, z);
    box(p, k.lit, 0.34, 0.12, 0.03, 0.26, 0.13, z);
    // side windows
    [-0.36, 0.08, 0.5].forEach((s) => box(p, k.lit, 0.03, 0.42, 0.28, 1.12, 0.42, -s + 0.08));
    // roof, parapet and a water tank
    box(p, k.main, 2.5, 0.08, 1.7, 0, 0.92, 0);
    [-0.83, 0.83].forEach((d) => box(p, k.deep, 2.5, 0.08, 0.05, 0, 1, d));
    [-1.23, 1.23].forEach((x) => box(p, k.deep, 0.05, 0.08, 1.7, x, 1, 0));
    cyl(p, k.pale, 0.16, 0.22, -0.8, 1.07, -0.4);
    box(p, k.pale, 0.4, 0.14, 0.3, 0.75, 1.03, -0.4);
  },
};

function buildFloor(parent: THREE.Object3D, key: FloorKey, i: number, k: Kit) {
  const g = group(parent, SITE_X, i * FLOOR_H, 0);
  box(g, k.plate, 2.5, 0.1, 1.7, 0, 0.05, 0);
  box(g, k.main, 2.52, 0.035, 1.72, 0, 0.03, 0);
  if (key !== "ui") {
    const h = FLOOR_H - 0.1;
    [-1.16, 1.16].forEach((x) => [-0.76, 0.76].forEach((z) => box(g, k.deep, 0.09, h, 0.09, x, 0.1 + h / 2, z)));
    // safety rail along the back
    box(g, k.pale, 2.3, 0.025, 0.025, 0, 0.42, -0.76);
  }
  const inner = group(g, 0, 0.1, 0);
  FIT_OUT[key](inner, k);
  bake(g);
  return g;
}

function buildCrane(parent: THREE.Object3D, k: Kit) {
  const crane = group(parent, CRANE.x, CRANE.y, CRANE.z);
  const mast = group(crane);
  box(mast, k.deep, 0.8, 0.16, 0.8, 0, 0.08, 0);
  [-0.13, 0.13].forEach((x) => [-0.13, 0.13].forEach((z) => box(mast, k.main, 0.05, CRANE_H, 0.05, x, CRANE_H / 2, z)));
  for (let n = 0; n * 0.34 + 0.34 < CRANE_H; n++) {
    const y = 0.34 + n * 0.34;
    const tilt = n % 2 ? 0.7 : -0.7;
    [-0.13, 0.13].forEach((s) => {
      box(mast, k.main, 0.36, 0.03, 0.03, 0, y, s).rotation.z = tilt;
      box(mast, k.main, 0.03, 0.03, 0.36, s, y, 0).rotation.x = tilt;
    });
  }
  bake(mast);

  // everything above the mast turns together
  const jib = group(crane, 0, CRANE_H, 0);
  const arm = group(jib);
  [-0.1, 0.1].forEach((z) => box(arm, k.main, 4, 0.06, 0.06, -1.25, 0.02, z));
  box(arm, k.main, 3.1, 0.045, 0.045, -1.65, 0.26, 0);
  for (let i = 0; i < 11; i++) box(arm, k.main, 0.03, 0.34, 0.03, -3.08 + i * 0.29, 0.14, 0).rotation.z = i % 2 ? 0.7 : -0.7;
  box(arm, k.main, 0.09, 0.85, 0.09, 0, 0.42, 0);
  const stay = (x: number) => {
    const len = Math.hypot(x, 0.6);
    box(arm, k.deep, len, 0.02, 0.02, x / 2, 0.54, 0).rotation.z = -Math.atan2(0.6, x) + (x < 0 ? Math.PI : 0);
  };
  stay(-2.3);
  stay(0.7);
  box(arm, k.deep, 0.46, 0.46, 0.4, 0.7, -0.14, 0);
  soft(arm, k.main, 0.34, 0.4, 0.32, -0.02, -0.2, 0.3, 0.04);
  box(arm, k.lit, 0.26, 0.2, 0.02, -0.02, -0.14, 0.465);
  box(arm, k.lit, 0.02, 0.2, 0.22, -0.195, -0.14, 0.31);
  bake(arm);

  const trolley = group(jib, -2.15, -0.03, 0);
  box(trolley, k.deep, 0.26, 0.08, 0.3);
  const rope = box(trolley, k.deep, 0.022, 1, 0.022);
  const hook = group(trolley);
  box(hook, k.deep, 0.14, 0.12, 0.1);
  // four slings from the hook to the corners of whatever it carries
  const corners = [-1.16, 1.16].flatMap((x) => [-0.76, 0.76].flatMap((z) => [0, 0, 0, x, -0.42, z]));
  const slings = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(corners, 3)),
    new THREE.LineBasicMaterial(),
  );
  hook.add(slings);
  return { crane, jib, trolley, rope, hook, slings };
}

// the engineer, with plans in hand, and a small robot helping: both belong to "How I build"
function buildCrew(parent: THREE.Object3D, k: Kit) {
  const you = group(parent, 1.12, 0.02, 1.3);
  [-0.06, 0.06].forEach((x) => box(you, k.deep, 0.08, 0.24, 0.09, x, 0.12, 0));
  soft(you, k.main, 0.26, 0.3, 0.16, 0, 0.38, 0, 0.04);
  box(you, k.lit, 0.27, 0.035, 0.17, 0, 0.38, 0);
  add(you, new THREE.SphereGeometry(0.1, 14, 10), k.pale, 0, 0.62, 0);
  add(you, new THREE.SphereGeometry(0.118, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), k.lit, 0, 0.64, 0);
  cyl(you, k.lit, 0.15, 0.02, 0, 0.645, 0.02);
  box(you, k.plate, 0.22, 0.14, 0.015, 0, 0.36, 0.15).rotation.x = -0.6;
  you.rotation.y = 0.35;
  bake(you);

  const bot = group(parent, 1.72, 0.02, 1.2);
  soft(bot, k.main, 0.28, 0.22, 0.24, 0, 0.19, 0, 0.05);
  soft(bot, k.pale, 0.24, 0.17, 0.2, 0, 0.4, 0, 0.05);
  [-0.055, 0.055].forEach((x) => box(bot, k.lit, 0.045, 0.055, 0.02, x, 0.41, 0.1));
  [-0.12, 0.12].forEach((x) => (cyl(bot, k.deep, 0.07, 0.06, x, 0.07, 0).rotation.z = Math.PI / 2));
  cyl(bot, k.deep, 0.01, 0.1, 0, 0.53, 0, 0.01, 6);
  add(bot, new THREE.SphereGeometry(0.025, 8, 6), k.lit, 0, 0.59, 0);
  bake(bot);
  return { you, bot };
}

export default function StackScene({ active, onPick }: { active: LayerKey | null; onPick: (part: LayerKey | null) => void }) {
  const { cond, phase } = useWeather();
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  // which part of the site is at a point on the screen; filled in once the scene exists
  const partAt = useRef<(clientX: number, clientY: number) => LayerKey | null>(() => null);
  const tapped = useRef(false);

  const host = useScene(({ el, scene, camera, pointer, reduce }) => {
    const sky = new THREE.HemisphereLight(0xffffff, 0x555566, 1.5);
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(4, 9, 7);
    scene.add(sky, sun);

    const mat = (roughness: number) => new THREE.MeshStandardMaterial({ roughness });
    const kits = Object.fromEntries(
      PARTS.map((p) => [p, { plate: mat(0.9), main: mat(0.6), deep: mat(0.8), pale: mat(0.7), lit: mat(0.4) }]),
    ) as Record<LayerKey, Kit>;

    const site = new THREE.Group();
    site.position.y = -2.8;
    scene.add(site);
    const ground = group(site);
    soft(ground, kits.build.plate, 5, 0.12, 3.6, 0.15, -0.06, 0.1, 0.06);
    [-1.4, -0.6, 0.2].forEach((x) => {
      cyl(ground, kits.build.main, 0.08, 0.2, x, 0.11, 1.55, 0.02, 10);
      box(ground, kits.build.main, 0.2, 0.02, 0.2, x, 0.01, 1.55);
    });
    bake(ground);

    const floors = FLOORS.map((key, i) => ({ key, i, g: buildFloor(site, key, i, kits[key]), out: 0 }));
    const crane = buildCrane(site, kits.build);
    const crew = buildCrew(site, kits.build);

    /* labels are real text over the canvas, so they stay sharp and always face the reader */
    const labels = PARTS.map((part) => {
      const tag = document.createElement("span");
      tag.className = "kj-stack-label";
      tag.textContent = LAYER_LABEL[part];
      el.appendChild(tag);
      const floor = floors.find((f) => f.key === part);
      const at = floor ? group(floor.g, -1.3, 0.5, 0.85) : group(crane.crane, 0.2, 2.9, 0.2);
      return { part, tag, at, left: !!floor };
    });

    /* pointing at the site: fixed boxes, so a floor that slides out doesn't slip from under the pointer */
    const targets = new THREE.Group();
    site.add(targets);
    const noDraw = new THREE.MeshBasicMaterial();
    const target = (part: LayerKey, w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = add(targets, new THREE.BoxGeometry(w, h, d), noDraw, x, y, z);
      m.visible = false; // never drawn, but still found by the raycaster
      m.userData.part = part;
    };
    floors.forEach((f) => target(f.key, 2.6, FLOOR_H, 1.8, SITE_X, (f.i + 0.5) * FLOOR_H, 0));
    target("build", 0.8, CRANE_H + 0.4, 0.8, CRANE.x, CRANE_H / 2, CRANE.z);
    target("build", 4.2, 0.7, 0.8, 0.4, CRANE_H + 0.1, 0);
    target("build", 1.3, 0.8, 0.6, 1.45, 0.4, 1.25);

    const ray = new THREE.Raycaster();
    partAt.current = (clientX, clientY) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2),
        camera,
      );
      return ray.intersectObjects(targets.children)[0]?.object.userData.part ?? null;
    };

    const retheme = () => {
      const bg = cssColor("--color-bg"),
        text = cssColor("--color-text"),
        accent = cssColor("--color-accent");
      const white = new THREE.Color("#ffffff");
      const light = bg.getHSL({ h: 0, s: 0, l: 0 }).l > 0.45;
      // the light carries the hour and the weather; the parts keep their own hues
      sky.color.copy(white).lerp(bg, light ? 0.35 : 0.15);
      sky.intensity = light ? 1.6 : 1.05;
      sun.color.copy(white).lerp(accent, light ? 0.12 : 0.25);
      sun.intensity = light ? 2 : 1.35;
      PARTS.forEach((part) => {
        const hue = new THREE.Color(HUE[part]);
        const k = kits[part];
        k.main.color.copy(hue);
        k.deep.color.copy(hue).lerp(light ? text : bg, 0.5);
        k.pale.color.copy(hue).lerp(white, light ? 0.62 : 0.45);
        k.plate.color.copy(bg).lerp(light ? white : text, light ? 0.45 : 0.22);
        k.lit.color.copy(hue).lerp(white, 0.75);
        // windows and lamps turn on after dark
        k.lit.emissive.set("#ffd9a0").lerp(hue, 0.15);
        k.lit.emissiveIntensity = light ? 0.08 : 0.9;
        labels.find((l) => l.part === part)!.tag.style.borderColor = `#${hue.getHexString()}`;
      });
      crane.slings.material.color.copy(kits.build.deep.color);
    };

    const see = Object.fromEntries(PARTS.map((p) => [p, 1])) as Record<LayerKey, number>;
    const p = new THREE.Vector3();
    const look = new THREE.Vector3(0.12, 0.06, 0);
    const from = new THREE.Vector3(6.95, 4.75, 13.4).sub(look);
    const jibAim = Math.asin(-CRANE.z / (CRANE.x - SITE_X)); // points the jib at the middle of the building
    const HOVER = 0.55; // slings plus hook, above a carried floor's slab
    let built = reduce ? 1 : 0;

    // Crane pose for a given moment of the build. Each floor takes an equal share: the hook comes up, a floor
    // appears on it, and it goes down.
    const pose = (t: number) => {
      const n = Math.min(FLOORS.length - 1, Math.floor(built * FLOORS.length));
      const f = built * FLOORS.length - n;
      const done = built >= 1;
      const jibY = CRANE_H - 0.03;
      let hookY = jibY - HOOK_REST + (reduce ? 0 : Math.sin(t * 0.7) * 0.1);
      floors.forEach((fl) => {
        const home = fl.i * FLOOR_H;
        let y = home,
          size = 1;
        if (!done && fl.i > n) size = 0;
        else if (!done && fl.i === n) {
          size = ease(clamp01((f - 0.1) / 0.2));
          const down = ease(clamp01((f - 0.3) / 0.7));
          const tall = fl.key === "ui" ? 1.05 : FLOOR_H;
          const top = Math.max(home, jibY - HOVER - tall - 0.1);
          y = top + (home - top) * down;
          hookY = y + tall + HOVER * 0.8;
        }
        fl.g.visible = size > 0.01;
        fl.g.scale.setScalar(Math.max(0.01, size));
        fl.g.position.y = y;
      });
      const rope = Math.max(0.1, jibY - hookY);
      crane.rope.scale.y = rope;
      crane.rope.position.y = -rope / 2;
      crane.hook.position.y = -rope;
      crane.slings.visible = !done && f > 0.15;
      // once the work is done the crane idles, swinging slowly
      idle += ((done && !reduce ? 1 : 0) - idle) * 0.02;
      crane.jib.rotation.y = jibAim + Math.sin(t * 0.25) * 0.22 * idle;
      crane.hook.rotation.y = -crane.jib.rotation.y; // the load stays square to the building
      crane.trolley.position.x = -2.15 + Math.sin(t * 0.33) * 0.6 * idle;
    };
    let idle = 0;

    return {
      retheme,
      dispose: () => {
        labels.forEach((l) => l.tag.remove());
        noDraw.dispose();
      },
      tick: (t, dt) => {
        const on = activeRef.current;
        const r = el.getBoundingClientRect();
        const w = r.width,
          h = r.height;

        // a tapped part stays lit, but only while the site is around to explain why the skills are dimmed
        if (on && tapped.current && (r.bottom < window.innerHeight * 0.3 || r.top > window.innerHeight * 0.8)) {
          tapped.current = false;
          onPick(null);
        }

        // the build follows the scroll and never runs backwards; it's finished once the site is mostly in view
        const goal = clamp01((window.innerHeight - r.top) / Math.min(window.innerHeight, h * 1.05) - 0.15) / 0.75;
        if (goal > built) built = Math.min(1, goal, built + dt / BUILD_SECONDS);
        pose(t);

        floors.forEach((f) => {
          f.out += ((on === f.key ? 0.75 : 0) - f.out) * 0.12;
          f.g.position.z = f.out;
        });
        crew.bot.position.y = 0.02 + (reduce ? 0 : Math.abs(Math.sin(t * 2.2)) * 0.035);
        crew.bot.rotation.y = reduce ? 0 : Math.sin(t * 0.8) * 0.35;

        site.rotation.y = pointer.x * 0.14 + (reduce ? 0 : Math.sin(t * 0.3) * 0.03);
        const fit = Math.max(1, 0.94 / camera.aspect); // step back when the box is taller than wide
        camera.position.copy(from).multiplyScalar(fit).add(look);
        camera.lookAt(look);
        camera.updateMatrixWorld();
        site.updateMatrixWorld(true);

        PARTS.forEach((part) => {
          see[part] += ((on && on !== part ? 0.22 : 1) - see[part]) * 0.14;
          const faded = see[part] < 0.985;
          Object.values(kits[part]).forEach((m) => {
            if (m.transparent !== faded) {
              m.transparent = faded;
              m.needsUpdate = true;
            }
            m.opacity = faded ? see[part] : 1;
          });
        });

        labels.forEach(({ part, tag, at, left }) => {
          at.getWorldPosition(p).project(camera);
          const lw = tag.offsetWidth,
            lh = tag.offsetHeight;
          const x = (p.x * 0.5 + 0.5) * w + (left ? -lw - 10 : 10);
          const y = (-p.y * 0.5 + 0.5) * h - lh / 2;
          tag.style.transform = `translate(${Math.min(w - lw, Math.max(0, x)).toFixed(1)}px, ${y.toFixed(1)}px)`;
          const floor = floors.find((f) => f.key === part);
          const there = floor ? clamp01((built * FLOORS.length - floor.i - 0.6) / 0.4) : 1;
          tag.style.opacity = String(there * (0.2 + 0.8 * see[part]));
        });
      },
    };
  }, `${cond}-${phase}`);

  // Touch has no hover: a tap picks a part, and a second tap (or one beside the building) lets it go.
  return (
    <div
      ref={host}
      style={{ position: "relative", width: "100%", height: "100%" }}
      aria-hidden
      onPointerDown={(e) => (tapped.current = e.pointerType !== "mouse")}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const part = partAt.current(e.clientX, e.clientY);
        e.currentTarget.style.cursor = part ? "pointer" : "";
        onPick(part);
      }}
      onPointerLeave={(e) => e.pointerType === "mouse" && onPick(null)}
      onClick={(e) => {
        if (!tapped.current) return;
        const part = partAt.current(e.clientX, e.clientY);
        onPick(part === active ? null : part);
      }}
    />
  );
}
