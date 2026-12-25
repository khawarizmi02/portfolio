// Low-poly KLIA and Sepang for the footer, seen from a raised three-quarter view.
//   KLIA   – control tower, the terminal's arched "forest" roof, contact pier with parked jets, and a runway with
//            a plane taking off every 16 s
//   Sepang – the real circuit layout (traced from bacinger/f1-circuits, MIT), the grandstand between
//            its twin straights, and a car lapping it
// The control tower, terminal and grandstand are Sculta models (models/src/*.sculta); the rest is built here.
// Oil palms fill the gaps. Weather, fog and lighting come from Skyline.
import * as THREE from "three";
import type GUI from "lil-gui";
import { loadLandmark, type Landmark } from "./landmark";

const flat = (o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.85, ...o });

// Sepang International Circuit centreline in metres (x east, z south), starting on the main straight heading for T1.
// prettier-ignore
const SEPANG = [
  -147,24, -447,49, -461,47, -474,41, -482,32, -487,20, -487,6, -482,-8, -471,-19, -455,-24, -436,-20, -402,-8,
  -391,-10, -381,-19, -378,-31, -381,-46, -391,-62, -415,-90, -424,-107, -431,-128, -434,-149, -434,-172, -428,-230,
  -419,-257, -405,-285, -390,-302, -368,-322, -345,-338, -320,-347, -183,-391, -80,-431, -11,-461, 33,-481, 48,-487,
  60,-487, 70,-481, 73,-468, 92,-362, 104,-308, 121,-241, 133,-216, 146,-198, 169,-179, 192,-167, 215,-161, 237,-160,
  263,-164, 289,-174, 307,-188, 343,-226, 361,-236, 389,-246, 412,-247, 436,-244, 455,-236, 472,-223, 673,6, 674,17,
  670,30, 635,107, 625,114, 613,117, 429,127, 256,147, 161,163, 152,170, 149,182, 157,196, 224,233, 239,248, 250,270,
  255,292, 254,325, 250,352, 243,379, 227,413, 203,448, 190,456, 177,458, 163,455, 152,448, -60,275, -75,270, -94,269,
  -114,274, -192,313, -212,319, -237,323, -258,322, -298,315, -325,304, -343,290, -367,259, -375,236, -376,222,
  -366,206, -345,197, 493,44, 505,34, 514,13, 510,-3, 494,-19, 469,-23,
];
// Hand-placed pieces. In dev, the "Tweak footer scene" panel edits these live; its "Copy layout" button
// puts the current values on the clipboard, ready to paste over this object.
// prettier-ignore
export const LAYOUT = {
  grandstand: { height: 2.3 },
  terminal: { x: -6.4, z: -1.1, scale: 1 },
  tower: { x: -1.5, z: -2.4, scale: 1.1 },
  kliaLabel: { x: -5.6, y: 2.5, z: -3.2 },
  sepangLabel: { x: 5.83, y: 2.1, z: -4.9 },
};

const TRACK_SCALE = 0.0078;
// KLIA's models are in metres too, drawn larger than the circuit so the airport still reads
const KLIA_SCALE = 0.0225;
const TRACK_AT = new THREE.Vector3(5.1, 0, -1.7);
const trackPoint = (x: number, z: number) => new THREE.Vector3(x * TRACK_SCALE, 0, z * TRACK_SCALE).add(TRACK_AT);

// Flat rounded rectangle on the ground, x0..x1 by zMin..zMax, facing up.
function roundedRect(x0: number, zMin: number, x1: number, zMax: number, r: number) {
  // drawn in shape space where y = -z, so rotating -90° about x lays it flat with the face up
  const z0 = -zMax,
    z1 = -zMin;
  const s = new THREE.Shape();
  s.moveTo(x0 + r, z0);
  s.lineTo(x1 - r, z0);
  s.quadraticCurveTo(x1, z0, x1, z0 + r);
  s.lineTo(x1, z1 - r);
  s.quadraticCurveTo(x1, z1, x1 - r, z1);
  s.lineTo(x0 + r, z1);
  s.quadraticCurveTo(x0, z1, x0, z1 - r);
  s.lineTo(x0, z0 + r);
  s.quadraticCurveTo(x0, z0, x0 + r, z0);
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

function palm(trunk: THREE.Material, leaf: THREE.Material, rnd: () => number) {
  const g = new THREE.Group();
  const h = 0.8 + rnd() * 0.6;
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, h, 5), trunk);
  t.position.y = h / 2;
  g.add(t);
  const frond = new THREE.ConeGeometry(0.07, 0.6, 3);
  frond.translate(0, 0.3, 0);
  for (let i = 0; i < 7; i++) {
    const f = new THREE.Mesh(frond, leaf);
    f.position.y = h;
    f.rotation.set(0, (i / 7) * Math.PI * 2 + rnd(), 1.1 + rnd() * 0.5, "YXZ");
    f.scale.set(1, 1, 0.35);
    g.add(f);
  }
  g.rotation.z = (rnd() - 0.5) * 0.15;
  return g;
}

// Flat strip that follows a curve, for the circuit and its edge lines.
function ribbon(curve: THREE.Curve<THREE.Vector3>, width: number, y: number, n = 600) {
  const pos: number[] = [];
  const edge = (u: number) => {
    const p = curve.getPointAt(u % 1),
      t = curve.getTangentAt(u % 1);
    const s = new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(width / 2);
    return [p.clone().add(s).setY(y), p.clone().sub(s).setY(y)];
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = edge(i / n),
      [c, d] = edge((i + 1) / n);
    [a, c, b, b, c, d].forEach((v) => pos.push(v.x, v.y, v.z));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function plane(body: THREE.Material, accent: THREE.Material) {
  const g = new THREE.Group();
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 1.1, 8), body);
  fus.rotation.z = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 8), body);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 0.65;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.015, 1.0), body);
  wing.position.x = 0.05;
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.36), body);
  tailWing.position.x = -0.48;
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.012), accent);
  fin.position.set(-0.48, 0.12, 0);
  g.add(fus, nose, wing, tailWing, fin);
  return g;
}

function car(body: THREE.Material, dark: THREE.Material) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.08), body);
  b.position.y = 0.035;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.035, 0.1), dark);
  wing.position.set(-0.09, 0.07, 0);
  g.add(b, wing);
  return g;
}

// Place name floating over each landmark, redrawn in the current text colour.
function label(text: string) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
  sp.scale.set(2.8, 0.7, 1);
  sp.renderOrder = 10;
  const draw = (ink: string, line: string) => {
    const x = c.getContext("2d")!;
    x.clearRect(0, 0, 512, 128);
    x.font = "600 54px 'DM Sans', system-ui, sans-serif";
    x.textAlign = "center";
    x.letterSpacing = "10px";
    x.fillStyle = ink;
    x.fillText(text, 256, 72);
    x.fillStyle = line;
    x.fillRect(244, 96, 24, 4);
    tex.needsUpdate = true;
  };
  return { sp, draw };
}

export function buildSouth(glow: (c: THREE.Color, size: number) => THREE.Sprite) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const concrete = flat();
  const roof = flat({ roughness: 0.5, metalness: 0.15 });
  const skylight = flat({ roughness: 0.3, side: THREE.DoubleSide });
  const canopy = flat({ roughness: 0.7 });
  const seats = flat();
  const glass = flat({ roughness: 0.3, metalness: 0.4 });
  const tipMat = flat();
  const asphalt = new THREE.MeshStandardMaterial({ roughness: 1 });
  const paint = new THREE.MeshBasicMaterial();
  const apron = new THREE.MeshStandardMaterial({ roughness: 1 });
  const grass = new THREE.MeshStandardMaterial({ roughness: 1 });
  const trunk = flat();
  const leaf = flat({ roughness: 0.9 });
  const planeMat = flat({ roughness: 0.4 });
  const accentMat = flat({ roughness: 0.5 });
  const lightMat = new THREE.MeshBasicMaterial({ color: "#ffd9a0" });

  const group = new THREE.Group();
  const glows: THREE.Sprite[] = [];

  /* ── KLIA ── */
  const apronMesh = new THREE.Mesh(roundedRect(-11.4, -5.6, -0.4, 2.4, 0.6), apron);
  apronMesh.position.y = 0.004;
  group.add(apronMesh);

  const loads: Promise<unknown>[] = [];
  const tower = new THREE.Group();
  // lightning target (moved onto the model's own anchor once it loads)
  tower.userData.tip = new THREE.Vector3(0, 2.93, 0);
  group.add(tower);
  // glows ride on the tower, so they follow it when it's moved or scaled
  const cabGlow = glow(new THREE.Color("#e6f0ff"), 1.05);
  cabGlow.position.set(0, 2.5, 0.1);
  const beacon = glow(new THREE.Color("#ff6b5a"), 0.55);
  beacon.position.set(0, 2.98, 0);
  tower.add(cabGlow, beacon);
  glows.push(cabGlow, beacon);

  loads.push(
    loadLandmark("/models/klia_tower.glb", KLIA_SCALE, { concrete, glass, roof }).then(({ group: model, anchors }) => {
      tower.add(model);
      tower.userData.tip = anchors.tip;
      cabGlow.position.copy(anchors.cab);
      beacon.position.copy(anchors.tip);
    }),
  );

  // terminal hall and contact pier, with jets parked nose-in at the pier's gates
  const terminal = new THREE.Group();
  group.add(terminal);
  loads.push(
    loadLandmark("/models/klia_terminal.glb", KLIA_SCALE, { concrete, glass, roof, lights: skylight }).then(
      ({ group: model }) => terminal.add(model),
    ),
  );
  [-150, -105, -60, 60, 105, 150].forEach((x) => {
    const p = plane(planeMat, accentMat);
    p.scale.setScalar(0.75);
    p.rotation.y = Math.PI / 2; // nose toward the pier
    p.position.set(x * KLIA_SCALE + 0.17, 0.1, 1.1);
    terminal.add(p);
  });

  const runway = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.02, 0.7), asphalt);
  runway.position.set(-5.9, 0.012, 1.5);
  group.add(runway);
  const dash = new THREE.BoxGeometry(0.35, 0.005, 0.04);
  for (let x = -11.3; x < -0.4; x += 0.7) {
    const d = new THREE.Mesh(dash, paint);
    d.position.set(x, 0.026, 1.5);
    group.add(d);
  }
  const runwayLights = new THREE.Group();
  const bulb = new THREE.SphereGeometry(0.03, 4, 3);
  for (let x = -11.5; x < -0.2; x += 0.55)
    [1.13, 1.87].forEach((z) => {
      const b = new THREE.Mesh(bulb, lightMat);
      b.position.set(x, 0.04, z);
      runwayLights.add(b);
    });
  group.add(runwayLights);

  const jet = plane(planeMat, accentMat);
  const jetLight = glow(new THREE.Color("#ffffff"), 0.4);
  jet.add(jetLight);
  jetLight.position.set(-0.5, 0.2, 0);
  glows.push(jetLight);
  group.add(jet);

  /* ── Sepang ── */
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < SEPANG.length; i += 2) pts.push(trackPoint(SEPANG[i], SEPANG[i + 1]));
  const track = new THREE.CatmullRomCurve3(pts, true, "centripetal");
  const box = new THREE.Box3().setFromPoints(pts);
  const grassMesh = new THREE.Mesh(
    roundedRect(box.min.x - 0.5, box.min.z - 0.5, box.max.x + 0.5, box.max.z + 0.5, 0.8),
    grass,
  );
  grassMesh.position.y = 0.004;
  group.add(grassMesh);
  group.add(new THREE.Mesh(ribbon(track, 0.26, 0.01), paint)); // white edge lines peek out either side
  group.add(new THREE.Mesh(ribbon(track, 0.2, 0.014), asphalt));
  const startLine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.004, 0.22), paint);
  startLine.position.copy(trackPoint(-147, 24)).setY(0.018);
  group.add(startLine);

  // main grandstand: modelled in the circuit's own coordinates, so it lands between the twin straights by itself.
  // Its height is exaggerated, or the canopies would be too low to read at the circuit's small scale.
  const grand = new THREE.Group();
  grand.position.copy(TRACK_AT);
  // lightning target (moved onto the model's own anchor once it loads)
  grand.userData.tip = new THREE.Vector3(2.61, 1.38, 0.24);
  group.add(grand);
  const floods = ["umbrella", "stand_n", "stand_s"].map((name) => {
    const f = glow(new THREE.Color("#fff3d6"), 0.5);
    grand.add(f);
    glows.push(f);
    return { name, f };
  });
  let stand: Landmark | null = null;
  loads.push(
    loadLandmark("/models/sepang_grandstand.glb", TRACK_SCALE, { canopy, seats, concrete, tip: tipMat }).then(
      ({ group: model, anchors }) => {
        grand.add(model);
        stand = { group: model, anchors };
        place();
      },
    ),
  );

  const racer = car(accentMat, concrete);
  const tailLight = glow(new THREE.Color("#ff4d4d"), 0.3);
  racer.add(tailLight);
  tailLight.position.set(-0.11, 0.05, 0);
  glows.push(tailLight);
  group.add(racer);

  /* ── labels ── */
  const klia = label("KLIA");
  const sepang = label("SEPANG");
  group.add(klia.sp, sepang.sp);

  const place = () => {
    const G = LAYOUT.grandstand,
      K = LAYOUT.terminal,
      T = LAYOUT.tower;
    if (stand) {
      // only the model is stretched; the glows just move, so they stay round
      const lift = new THREE.Vector3(1, G.height, 1);
      stand.group.scale.copy(lift);
      grand.userData.tip.copy(stand.anchors.tip).multiply(lift);
      floods.forEach(({ name, f }) => f.position.copy(stand!.anchors[name]).multiply(lift));
    }
    terminal.position.set(K.x, 0, K.z);
    terminal.scale.setScalar(K.scale);
    tower.position.set(T.x, 0, T.z);
    tower.scale.setScalar(T.scale);
    klia.sp.position.set(LAYOUT.kliaLabel.x, LAYOUT.kliaLabel.y, LAYOUT.kliaLabel.z);
    sepang.sp.position.set(LAYOUT.sepangLabel.x, LAYOUT.sepangLabel.y, LAYOUT.sepangLabel.z);
  };
  place();

  const addTweaks = (gui: GUI) => {
    const folder = (name: string, obj: Record<string, number>, ranges: Record<string, [number, number]>) => {
      const f = gui.addFolder(name);
      Object.entries(ranges).forEach(([k, [lo, hi]]) => f.add(obj, k, lo, hi, 0.01).onChange(place));
    };
    folder("Sepang grandstand", LAYOUT.grandstand, { height: [1, 3] });
    folder("KLIA terminal", LAYOUT.terminal, { x: [-11, 11], z: [-6, 3], scale: [0.5, 1.5] });
    folder("KLIA tower", LAYOUT.tower, { x: [-11, 11], z: [-6, 3], scale: [0.5, 2] });
    folder("KLIA label", LAYOUT.kliaLabel, { x: [-12, 12], y: [0, 5], z: [-8, 3] });
    folder("Sepang label", LAYOUT.sepangLabel, { x: [-12, 12], y: [0, 5], z: [-8, 3] });
    gui.add(
      {
        "Copy layout": () => {
          const round = (o: Record<string, number>) =>
            `{ ${Object.entries(o)
              .map(([k, v]) => `${k}: ${+v.toFixed(2)}`)
              .join(", ")} }`;
          const text = `export const LAYOUT = {\n${Object.entries(LAYOUT)
            .map(([k, v]) => `  ${k}: ${round(v)},`)
            .join("\n")}\n};`;
          console.log(text);
          navigator.clipboard?.writeText(text).catch(() => {});
        },
      },
      "Copy layout",
    );
  };

  /* ── oil palms: a plantation behind everything, and clumps at the far edges ── */
  for (let i = 0; i < 140; i++) {
    const x = (rnd() - 0.5) * 30,
      z = -11 + rnd() * 14;
    if (z > -6.4 && Math.abs(x) < 11.4) continue;
    const p = palm(trunk, leaf, rnd);
    p.position.set(x, 0, z);
    group.add(p);
  }

  const retheme = (bg: THREE.Color, text: THREE.Color, accent: THREE.Color, dark: number, k: number) => {
    const hex = (c: THREE.Color) => `#${c.getHexString()}`;
    concrete.color.copy(bg.clone().lerp(text, 0.36 * k));
    roof.color.copy(bg.clone().lerp(text, Math.min(0.7 * k, 0.88)));
    roof.color.lerp(new THREE.Color("#7f9a86"), 0.45);
    skylight.color.copy(bg.clone().lerp(text, 0.6 * k).lerp(new THREE.Color("#2a3340"), 0.35));
    skylight.emissive.set("#ffd9a0");
    skylight.emissiveIntensity = 0.9 * dark;
    canopy.color.copy(bg.clone().lerp(new THREE.Color("#fff6e0"), 0.75 - 0.35 * dark));
    canopy.emissive.set("#fff3d6");
    canopy.emissiveIntensity = 0.18 * dark;
    seats.color.copy(bg.clone().lerp(text, 0.2 * k).lerp(new THREE.Color("#2f8a5f"), 0.7));
    glass.color.copy(bg.clone().lerp(text, 0.45 * k).lerp(new THREE.Color("#8fb4d8"), 0.25));
    glass.emissive.set("#ffd9a0");
    glass.emissiveIntensity = 0.45 * dark;
    tipMat.color.copy(accent);
    tipMat.emissive.copy(accent);
    tipMat.emissiveIntensity = 0.15 + 1.05 * dark;
    asphalt.color.copy(bg.clone().lerp(new THREE.Color(0x000000), 0.55).lerp(text, 0.06));
    paint.color.copy(new THREE.Color(0xffffff).lerp(bg, 0.05 + 0.25 * dark));
    apron.color.copy(bg.clone().lerp(text, 0.14 * k));
    grass.color.copy(bg.clone().lerp(new THREE.Color("#4f8f4f"), 0.4 - 0.18 * dark));
    trunk.color.copy(bg.clone().lerp(new THREE.Color("#6b5641"), 0.55));
    leaf.color.copy(bg.clone().lerp(new THREE.Color("#3f7a4a"), 0.65 - 0.25 * dark));
    planeMat.color.copy(bg.clone().lerp(new THREE.Color(0xffffff), 0.8));
    accentMat.color.copy(accent);
    accentMat.emissive.copy(accent);
    accentMat.emissiveIntensity = 0.4 * dark;
    runwayLights.visible = dark > 0;
    klia.draw(hex(text), hex(accent));
    sepang.draw(hex(text), hex(accent));
  };

  // plane: rolls down the runway, rotates and climbs away over the circuit, then the next one lines up
  const animate = (t: number) => {
    const p = (t % 16) / 16;
    if (p < 0.45) {
      const q = p / 0.45;
      jet.position.set(-11 + 8.5 * q * q, 0.12, 1.5);
      jet.rotation.z = 0;
    } else {
      const q = (p - 0.45) / 0.55;
      jet.position.set(-2.5 + q * 13, 0.12 + q * q * 5.5, 1.5 - q * 2);
      jet.rotation.z = Math.min(0.28, q * 1.4);
    }
    const u = (t * 0.035) % 1;
    racer.position.copy(track.getPointAt(u)).setY(0.016);
    const tan = track.getTangentAt(u);
    racer.rotation.y = Math.atan2(-tan.z, tan.x);
  };

  return { group, glows, loads, targets: [tower, grand], retheme, animate, addTweaks };
}
