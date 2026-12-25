// ACTiV's door demo: staff queue at a face reader beside an office door. The reader scans each one in turn; the door
// opens for those with access and stays shut for the rest. Clicking someone flips their access and sends them next.
// With reduced motion nobody walks: whoever was changed last is shown at the reader, with the result.
// Loaded lazily with three.js.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { clamp01, cssColor, ease, useScene } from "./mount";
import { add, bake, box, cyl, group, soft, type Mat } from "./parts";
import { PEOPLE, type Access, type Person } from "./people";
import { useWeather } from "../weather/WeatherProvider";

const YES = "#35b37e";
const NO = "#e5534b";
const LOOK: Record<Person, { top: string; skin: string; hair: string }> = {
  Aina: { top: "#8d7be8", skin: "#d9a57e", hair: "#3a2c3f" },
  Farid: { top: "#d99a3d", skin: "#b98058", hair: "#2a211d" },
  Mei: { top: "#3fa7a0", skin: "#edc4a0", hair: "#1f1d26" },
};

type Spot = [x: number, z: number];
const DOOR_X = 1.15;
const DOOR_W = 1;
const DOOR_H = 1.75;
const WALL_H = 2.35;
const QUEUE: Spot[] = [
  [-0.62, 0.62], // at the reader
  [-1.55, 0.62],
  [-2.45, 0.62],
];
const LAST = QUEUE.length - 1;
const WAY_IN: Spot[] = [[-0.2, 1.15], [0.75, 1.1], [DOOR_X, 0.45], [DOOR_X, -0.85]];
const WAY_BACK: Spot[] = [[-0.8, 1.35], [-2.4, 1.35], QUEUE[LAST]];
const SPEED = 1.25; // units per second
const SCAN_SECONDS = 1.1;
const RESULT_SECONDS = 0.8;
const HEAD = 1.13; // height of the middle of a face

function buildOffice(parent: THREE.Object3D, wall: Mat, trim: Mat, floor: Mat, lit: Mat) {
  const g = group(parent);
  soft(g, floor, 5.9, 0.14, 3.7, -0.25, -0.07, 0.15, 0.06);
  const left = -1.05,
    right = 2.3,
    back = -1.45;
  const doorL = DOOR_X - DOOR_W / 2,
    doorR = DOOR_X + DOOR_W / 2;
  const mid = (left + right) / 2,
    wide = right - left;
  // front wall, in three pieces around the doorway
  box(g, wall, doorL - left, WALL_H, 0.1, (left + doorL) / 2, WALL_H / 2, 0);
  box(g, wall, right - doorR, WALL_H, 0.1, (right + doorR) / 2, WALL_H / 2, 0);
  box(g, wall, DOOR_W, WALL_H - DOOR_H, 0.1, DOOR_X, (WALL_H + DOOR_H) / 2, 0);
  // the lit room behind it
  box(g, lit, wide, WALL_H, 0.08, mid, WALL_H / 2, back);
  [left + 0.04, right - 0.04].forEach((x) => box(g, wall, 0.08, WALL_H, -back, x, WALL_H / 2, back / 2));
  box(g, trim, wide + 0.24, 0.12, -back + 0.34, mid, WALL_H + 0.06, back / 2);
  // door frame, doormat and a window
  [doorL - 0.03, doorR + 0.03].forEach((x) => box(g, trim, 0.07, DOOR_H + 0.05, 0.16, x, DOOR_H / 2, 0));
  box(g, trim, DOOR_W + 0.13, 0.07, 0.16, DOOR_X, DOOR_H + 0.03, 0);
  box(g, trim, 0.86, 0.02, 0.4, DOOR_X, 0.01, 0.42);
  box(g, trim, 0.92, 0.72, 0.13, -0.4, 1.5, 0);
  box(g, lit, 0.8, 0.6, 0.15, -0.4, 1.5, 0);
  box(g, trim, 0.03, 0.6, 0.16, -0.4, 1.5, 0);
  bake(g);
}

function buildPerson(parent: THREE.Object3D, name: Person, shade: THREE.Material) {
  const look = LOOK[name];
  const mat = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  const top = mat(look.top),
    skin = mat(look.skin),
    hair = mat(look.hair);
  const g = group(parent);
  const body = group(g);
  soft(body, top, 0.36, 0.48, 0.22, 0, 0.71, 0, 0.07);
  [-0.22, 0.22].forEach((x) => {
    soft(body, top, 0.09, 0.4, 0.11, x, 0.73, 0, 0.04);
    add(body, new THREE.SphereGeometry(0.05, 10, 8), skin, x, 0.52, 0);
  });
  add(body, new THREE.SphereGeometry(0.155, 18, 14), skin, 0, HEAD, 0);
  add(body, new THREE.SphereGeometry(0.172, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, HEAD + 0.02, -0.02).rotation.x = -0.35;
  if (name !== "Farid") soft(body, hair, 0.29, 0.26, 0.12, 0, HEAD - 0.1, -0.11, 0.05);
  [-0.055, 0.055].forEach((x) => add(body, new THREE.SphereGeometry(0.018, 8, 6), hair, x, HEAD, 0.15));
  bake(body);
  const legs = [-0.09, 0.09].map((x) => {
    const leg = group(g, x, 0.48, 0);
    soft(leg, hair, 0.13, 0.48, 0.14, 0, -0.24, 0, 0.04);
    return leg;
  });
  const shadow = add(g, new THREE.CircleGeometry(0.27, 24), shade, 0, 0.012, 0);
  shadow.rotation.x = -Math.PI / 2;
  // never drawn, but still found by the raycaster
  const target = add(g, new THREE.BoxGeometry(0.6, 1.45, 0.5), shade, 0, 0.7, 0);
  target.visible = false;
  target.userData.person = name;
  return { name, g, body, legs, target, path: [] as Spot[], turn: Math.PI / 2, step: 0 };
}

export default function DoorScene({ access, onToggle }: { access: Access; onToggle: (who: Person) => void }) {
  const { cond, phase } = useWeather();
  const accessRef = useRef(access);
  useEffect(() => {
    accessRef.current = access;
  }, [access]);
  const personAt = useRef<(clientX: number, clientY: number) => Person | null>(() => null);

  const host = useScene(({ el, scene, camera, pointer, reduce }) => {
    const sky = new THREE.HemisphereLight(0xffffff, 0x555566, 1.5);
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(-4, 8, 7);
    scene.add(sky, sun);

    const mat = (roughness: number) => new THREE.MeshStandardMaterial({ roughness });
    const wall = mat(0.9),
      trim = mat(0.7),
      floor = mat(0.9),
      lit = mat(0.6),
      panel = mat(0.45),
      lamp = mat(0.4);
    const shade = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false });

    const site = group(scene);
    buildOffice(site, wall, trim, floor, lit);

    // two door panels that slide apart, just behind the wall
    const panels = [-1, 1].map((side) => {
      const p = group(site, DOOR_X + (side * DOOR_W) / 4, 0, -0.09);
      box(p, panel, DOOR_W / 2 - 0.01, DOOR_H, 0.05, 0, DOOR_H / 2, 0);
      box(p, trim, 0.03, 0.4, 0.09, -side * 0.17, 0.95, 0);
      return { side, p };
    });

    box(site, lamp, DOOR_W, 0.09, 0.08, DOOR_X, DOOR_H + 0.19, 0.08); // the light over the door

    // the face reader, on a post and turned to the person in front of it
    const post = group(site, 0.12, 0, 0.5);
    cyl(post, trim, 0.17, 0.05, 0, 0.025, 0);
    cyl(post, trim, 0.045, 0.95, 0, 0.5, 0);
    const reader = group(post, 0, 1.12, 0);
    reader.rotation.y = -0.98;
    soft(reader, trim, 0.32, 0.46, 0.09, 0, 0, 0, 0.04);
    box(reader, lamp, 0.25, 0.34, 0.02, 0, 0.02, 0.045);

    // the scan: a thin sheet of light from the reader to the face, sweeping up and down
    const beamGeo = new THREE.BufferGeometry();
    beamGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, -0.58, 0, -0.14, -0.58, 0, 0.17], 3));
    const beamMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const beam = add(site, beamGeo, beamMat, 0.05, HEAD, 0.55);

    const people = PEOPLE.map((name) => buildPerson(site, name, shade));
    const get = (name: Person) => people.find((p) => p.name === name)!;

    /* labels are real text over the canvas, so they stay sharp */
    const label = () => {
      const tag = document.createElement("span");
      tag.className = "kj-stack-label";
      el.appendChild(tag);
      return tag;
    };
    const names = people.map((p) => {
      const tag = label();
      tag.textContent = p.name;
      return tag;
    });
    const verdict = label();
    const verdictAt = new THREE.Vector3(DOOR_X, WALL_H + 0.42, 0.1);

    const ray = new THREE.Raycaster();
    personAt.current = (clientX, clientY) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2),
        camera,
      );
      return ray.intersectObjects(people.filter((p) => p.g.visible).map((p) => p.target))[0]?.object.userData.person ?? null;
    };

    /* who is where: queue[0] is at the reader, or on the way to it */
    let queue: Person[] = [...PEOPLE];
    let stage: "arrive" | "scan" | "result" | "leave" = "arrive";
    let clock = 0;
    let granted = false;
    let open = 0;
    let known = { ...accessRef.current };
    let next: Person | null = null; // changed while at the door: comes straight back

    const lineUp = () => queue.forEach((name, i) => (get(name).path = [QUEUE[i]]));
    people.forEach((p, i) => p.g.position.set(QUEUE[i][0], 0, QUEUE[i][1]));

    // Someone's access was changed: they go next.
    const promote = (who: Person) => {
      const i = queue.indexOf(who);
      if (i === 0 && (stage === "arrive" || stage === "scan")) return; // about to be decided anyway
      if (i <= 0) {
        next = who;
        return;
      }
      queue.splice(i, 1);
      queue.splice(1, 0, who);
      // whoever is at the reader finishes first; the rest shuffle up behind
      queue.slice(1).forEach((name, n) => (get(name).path = [QUEUE[n + 1]]));
    };

    const walk = (p: (typeof people)[number], dt: number) => {
      const to = p.path[0];
      let heading = Math.PI / 2; // waiting: face the reader
      if (to) {
        const dx = to[0] - p.g.position.x,
          dz = to[1] - p.g.position.z;
        const left = Math.hypot(dx, dz),
          move = Math.min(left, SPEED * dt);
        if (left > 0.001) {
          p.g.position.x += (dx / left) * move;
          p.g.position.z += (dz / left) * move;
          heading = Math.atan2(dx, dz);
        }
        if (left - move < 0.005) p.path.shift();
        p.step += dt * 9;
      }
      const swing = to ? Math.sin(p.step) * 0.5 : 0;
      p.legs[0].rotation.x += (swing - p.legs[0].rotation.x) * 0.3;
      p.legs[1].rotation.x += (-swing - p.legs[1].rotation.x) * 0.3;
      p.body.position.y = to ? Math.abs(Math.cos(p.step)) * 0.025 : 0;
      const diff = Math.atan2(Math.sin(heading - p.turn), Math.cos(heading - p.turn));
      p.turn += diff * Math.min(1, dt * 10);
      p.g.rotation.y = p.turn;
    };

    const run = (dt: number) => {
      clock += dt;
      const p = get(queue[0]);
      if (stage === "arrive" && !p.path.length) {
        stage = "scan";
        clock = 0;
      } else if (stage === "scan" && clock > SCAN_SECONDS) {
        granted = accessRef.current[p.name];
        stage = "result";
        clock = 0;
      } else if (stage === "result" && clock > RESULT_SECONDS) {
        p.path = [...(granted ? WAY_IN : WAY_BACK)];
        stage = "leave";
        clock = 0;
      } else if (stage === "leave" && !p.path.length && (!granted || open < 0.03)) {
        if (granted) {
          // through the door and out of sight: join the back of the queue again
          p.g.position.set(QUEUE[LAST][0], 0, QUEUE[LAST][1]);
          p.g.scale.setScalar(0.01);
          p.turn = Math.PI / 2;
        }
        queue = [...queue.slice(1), p.name];
        if (next) {
          queue = [next, ...queue.filter((n) => n !== next)];
          next = null;
        }
        lineUp();
        stage = "arrive";
        clock = 0;
      }
      people.forEach((q) => {
        walk(q, dt);
        q.g.scale.setScalar(Math.min(1, q.g.scale.x + dt * 3));
      });
      // open for the person going in, shut once they are past the doorway
      const through = stage === "leave" && p.g.position.z < -0.6;
      const want = granted && (stage === "result" || stage === "leave") && !through ? 1 : 0;
      open = clamp01(open + Math.sign(want - open) * dt * 2.2);
    };

    // reduced motion: the changed person stands at the reader, already decided
    const still = () => {
      people.forEach((p) => {
        const [x, z] = QUEUE[queue.indexOf(p.name)];
        p.g.position.set(x, 0, z);
        p.g.rotation.y = Math.PI / 2;
      });
      stage = "result";
      granted = accessRef.current[queue[0]];
      open = granted ? 1 : 0;
    };

    const idleLamp = new THREE.Color();
    const signal = new THREE.Color();
    const yes = new THREE.Color(YES),
      no = new THREE.Color(NO);
    const at = new THREE.Vector3();
    const look = new THREE.Vector3(-0.28, 1.05, 0);
    const from = new THREE.Vector3(-2.9, 2.9, 9.1);

    const place = (tag: HTMLElement, v: THREE.Vector3, w: number, h: number) => {
      v.project(camera);
      const lw = tag.offsetWidth,
        lh = tag.offsetHeight;
      const x = (v.x * 0.5 + 0.5) * w - lw / 2,
        y = (-v.y * 0.5 + 0.5) * h - lh;
      tag.style.transform = `translate(${Math.min(w - lw, Math.max(0, x)).toFixed(1)}px, ${Math.max(0, y).toFixed(1)}px)`;
    };

    return {
      retheme: () => {
        const bg = cssColor("--color-bg"),
          text = cssColor("--color-text"),
          accent = cssColor("--color-accent");
        const white = new THREE.Color("#ffffff");
        const light = bg.getHSL({ h: 0, s: 0, l: 0 }).l > 0.45;
        sky.color.copy(white).lerp(bg, light ? 0.35 : 0.15);
        sky.intensity = light ? 1.6 : 1.05;
        sun.color.copy(white).lerp(accent, light ? 0.12 : 0.25);
        sun.intensity = light ? 2 : 1.35;
        floor.color.copy(bg).lerp(light ? white : text, light ? 0.45 : 0.2);
        wall.color.copy(bg).lerp(accent, 0.22).lerp(light ? white : text, light ? 0.45 : 0.16);
        trim.color.copy(bg).lerp(text, light ? 0.68 : 0.1).lerp(accent, 0.18);
        panel.color.copy(accent).lerp(bg, light ? 0.35 : 0.45);
        // the room's lights come on after dark
        lit.color.set("#fff1d6");
        lit.emissive.set("#ffd9a0");
        lit.emissiveIntensity = light ? 0.15 : 0.7;
        idleLamp.copy(accent).lerp(white, 0.3);
        beamMat.color.copy(idleLamp);
        shade.opacity = light ? 0.16 : 0.35;
      },
      dispose: () => [...names, verdict].forEach((tag) => tag.remove()),
      tick: (t, dt) => {
        const now = accessRef.current;
        const changed = PEOPLE.filter((n) => now[n] !== known[n]);
        known = { ...now };
        if (reduce) {
          if (changed.length) queue = [changed[0], ...queue.filter((n) => n !== changed[0])];
          still();
        } else {
          changed.forEach(promote);
          run(dt);
        }

        panels.forEach(({ side, p }) => (p.position.x = DOOR_X + side * (DOOR_W / 4 + ease(open) * (DOOR_W / 2 - 0.04))));

        const deciding = stage === "result" || (stage === "leave" && (granted || clock < 0.9));
        signal.copy(deciding ? (granted ? yes : no) : idleLamp);
        lamp.color.lerp(signal, 0.25);
        lamp.emissive.copy(lamp.color);
        lamp.emissiveIntensity = deciding ? 0.9 : 0.35;
        beam.visible = stage === "scan";
        beam.rotation.z = Math.sin(clock * 9) * 0.2;

        site.rotation.y = pointer.x * 0.1 + (reduce ? 0 : Math.sin(t * 0.3) * 0.015);
        const fit = Math.max(1, 1.4 / camera.aspect); // step back when the box is narrow
        camera.position.copy(from).multiplyScalar(fit).add(look);
        camera.lookAt(look);
        camera.updateMatrixWorld();
        site.updateMatrixWorld(true);

        const w = el.clientWidth,
          h = el.clientHeight;
        people.forEach((p, i) => {
          const tag = names[i];
          place(tag, at.set(0, 1.42, 0).applyMatrix4(p.g.matrixWorld), w, h);
          tag.style.borderColor = now[p.name] ? YES : NO;
          // inside the building there is nobody to point at
          tag.style.opacity = String(clamp01((p.g.position.z + 0.1) / 0.4) * p.g.scale.x);
        });
        place(verdict, site.localToWorld(at.copy(verdictAt)), w, h);
        verdict.textContent = stage === "scan" ? "Scanning" : granted ? "Access granted" : "No access";
        verdict.style.borderColor = stage === "scan" ? "currentColor" : granted ? YES : NO;
        verdict.style.opacity = stage === "scan" || deciding ? "1" : "0";
      },
    };
  }, `${cond}-${phase}`);

  return (
    <div
      ref={host}
      style={{ position: "relative", width: "100%", height: "100%" }}
      aria-hidden
      onPointerMove={(e) => {
        if (e.pointerType === "mouse") e.currentTarget.style.cursor = personAt.current(e.clientX, e.clientY) ? "pointer" : "";
      }}
      onClick={(e) => {
        const who = personAt.current(e.clientX, e.clientY);
        if (who) onToggle(who);
      }}
    />
  );
}
