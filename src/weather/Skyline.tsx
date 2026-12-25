// Low-poly 3D Kuala Lumpur skyline (Merdeka 118, Petronas Twin Towers, Menara KL, Sultan Abdul Samad) that wears the current weather.
// Colours come from the live palette tokens on :root, so it always matches the page.
// Loaded lazily so three.js stays out of the main bundle.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Condition } from "./useKLWeather";
import { DARKNESS, type Phase } from "./phases";
import { buildSouth } from "./southScene";
import { loadLandmark } from "./landmark";

// hero      – the original framing beside the headline
// panorama  – wide, low strip for the footer, showing KLIA and Sepang instead of the city centre
// flyover   – the same strip, but the camera descends from an aerial view as you reach the bottom
// rooftop   – a figure on a rooftop in the foreground, looking out at the city (About). Drop a model at
//             public/me.glb and it replaces the placeholder figure.
export type SkylineView = "hero" | "panorama" | "flyover" | "rooftop";

/* ── palette bridge: CSS oklch() tokens → THREE.Color via a 1×1 canvas ── */
const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
function cssColor(varName: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim() || "#888";
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = v;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return new THREE.Color(r / 255, g / 255, b / 255);
}

/* ── geometry ── */
// Turn Merdeka 118 so the camera sees both its sloped crown and the triangles on its front corner (radians about Y)
const MERDEKA_TURN = (75 * Math.PI) / 180;
// Menara KL stands on Bukit Nanas. The hill stays in code; the tower is a Sculta model loaded onto its top.
const NANAS_TOP = 0.42;
function bukitNanas(mat: THREE.Material) {
  const g = new THREE.Group();
  const hill = new THREE.Mesh(new THREE.SphereGeometry(1.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  hill.scale.y = 0.35;
  g.add(hill);
  // lightning target (moved onto the model's own anchor once it loads)
  g.userData.tip = new THREE.Vector3(0, 5.9, 0);
  return g;
}

// Sultan Abdul Samad Building sits in the foreground on Dataran Merdeka, drawn larger than the shared scale so its
// arcades and domes still read next to the towers.
const SAS_ENLARGE = 2.4;

// Placeholder low-poly person, ~1 unit tall, facing -z (toward the city).
function figure(mat: THREE.Material, accentMat: THREE.Material) {
  const g = new THREE.Group();
  const leg = new THREE.CylinderGeometry(0.05, 0.045, 0.46, 6);
  [-0.07, 0.07].forEach((x) => {
    const l = new THREE.Mesh(leg, mat);
    l.position.set(x, 0.23, 0);
    g.add(l);
  });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.36, 7), accentMat);
  torso.position.y = 0.64;
  const arm = new THREE.CylinderGeometry(0.035, 0.03, 0.36, 5);
  [-1, 1].forEach((s) => {
    const a = new THREE.Mesh(arm, accentMat);
    a.position.set(s * 0.19, 0.62, 0);
    a.rotation.z = s * 0.12;
    g.add(a);
  });
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), mat);
  head.position.y = 0.94;
  g.add(torso, head);
  return g;
}

function glowSprite(color: THREE.Color, size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = grad;
  x.fillRect(0, 0, 64, 64);
  const mat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c),
    color,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.setScalar(size);
  return sp;
}

function windowTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = "#000";
  x.fillRect(0, 0, 64, 128);
  for (let row = 0; row < 16; row++)
    for (let col = 0; col < 6; col++) {
      if (Math.random() < 0.45) continue;
      x.fillStyle = `rgba(255,${200 + Math.random() * 40},${130 + Math.random() * 60},${0.6 + Math.random() * 0.4})`;
      x.fillRect(4 + col * 10, 4 + row * 8, 5, 4);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ── per-weather lighting recipe ── */
type Recipe = {
  hemi: number;
  sun: number;
  sunColor: string;
  sunPos: [number, number, number];
  fog: number;
  windows: number;
  clouds: "none" | "light" | "dark" | "storm";
  rain: number;
};
function baseRecipe(cond: Condition, night: boolean): Recipe {
  switch (cond) {
    case "clear":
      return !night
        ? { hemi: 1.1, sun: 2.4, sunColor: "#ffd49a", sunPos: [6, 9, 5], fog: 0.035, windows: 0, clouds: "none", rain: 0 }
        : { hemi: 0.45, sun: 0.7, sunColor: "#b9c8ff", sunPos: [-5, 8, 4], fog: 0.03, windows: 1, clouds: "none", rain: 0 };
    case "cloudy":
      return { hemi: night ? 0.45 : 1.0, sun: night ? 0.2 : 0.5, sunColor: "#dfe6ef", sunPos: [3, 9, 6], fog: 0.05, windows: night ? 1 : 0.15, clouds: "light", rain: 0 };
    case "rain":
      return { hemi: night ? 0.4 : 1.5, sun: night ? 0.2 : 0.7, sunColor: "#cfe8e8", sunPos: [2, 9, 6], fog: 0.06, windows: night ? 1 : 0.4, clouds: "dark", rain: 500 };
    case "storm":
      return { hemi: night ? 0.3 : 1.25, sun: night ? 0.12 : 0.55, sunColor: "#c9c0ff", sunPos: [2, 9, 6], fog: 0.06, windows: night ? 1 : 0.55, clouds: "storm", rain: 900 };
    case "haze":
      return { hemi: night ? 0.5 : 0.5, sun: night ? 0.2 : 0.35, sunColor: "#ffcf8a", sunPos: [5, 6, 5], fog: 0.05, windows: night ? 0.8 : 0, clouds: "none", rain: 0 };
  }
}

// Day and night recipes blended by how dark the phase is, with a low coloured sun at dawn and dusk.
function recipe(cond: Condition, phase: Phase): Recipe {
  const day = baseRecipe(cond, false),
    night = baseRecipe(cond, true),
    dark = DARKNESS[phase];
  const at = (a: number, b: number) => a + (b - a) * dark;
  const r: Recipe = {
    ...(dark < 0.5 ? day : night),
    hemi: at(day.hemi, night.hemi),
    sun: at(day.sun, night.sun),
    fog: at(day.fog, night.fog),
    windows: at(day.windows, night.windows),
  };
  if (phase === "dawn" || phase === "dusk") {
    // rises on one side of the city, sets on the other; clouds and rain mute it
    r.sunPos = phase === "dawn" ? [8, 2.5, 4] : [-8, 2, 4];
    r.sunColor = phase === "dawn" ? "#ffb08a" : "#ff8a4c";
    r.sun = cond === "clear" ? 2.2 : Math.max(r.sun, 0.7);
  }
  // most of the city has gone to bed
  if (phase === "midnight") {
    r.windows *= 0.45;
    r.hemi *= 0.8;
  }
  return r;
}

export default function Skyline({ cond, phase, view = "hero" }: { cond: Condition; phase: Phase; view?: SkylineView }) {
  const host = useRef<HTMLDivElement>(null);
  const applyRef = useRef<(c: Condition, p: Phase) => void>(() => {});

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // hidden until the landmarks have loaded, then faded in
    renderer.domElement.style.opacity = "0";
    renderer.domElement.style.transition = "opacity 0.6s ease";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.04);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1);
    const sun = new THREE.DirectionalLight(0xffffff, 1);
    const flash = new THREE.PointLight(0xe8e6ff, 0, 30, 1.2);
    flash.position.set(0, 9, 2);
    scene.add(hemi, sun, flash);

    const bodyMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.85 });
    const steelMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.35, metalness: 0.6 });
    const tipMat = new THREE.MeshStandardMaterial({ flatShading: true, emissiveIntensity: 0, side: THREE.DoubleSide });
    const winTex = windowTexture();
    const fillerMat = new THREE.MeshStandardMaterial({
      flatShading: true,
      roughness: 0.9,
      emissive: 0xffffff,
      emissiveMap: winTex,
      emissiveIntensity: 0,
    });
    const groundMat = new THREE.MeshStandardMaterial({ roughness: 1 });

    // landmarks. Those modelled in Sculta load as .glb; the canvas stays hidden until they're in (see fade-in below).
    const landmarkLoads: Promise<unknown>[] = [];
    // Sculta models are in metres. Petronas is 452 m to the tip → 5.9 units; every landmark shares the scale, so
    // their real heights stay in proportion (Merdeka 118 comes out about 1.5× taller).
    const METRES = 5.9 / 452;
    const klccLightsMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.3, metalness: 0.2 });
    const klcc = new THREE.Group();
    // lightning target: the east tower's needle (moved onto the model's own anchor once it loads)
    const twinR = new THREE.Object3D();
    twinR.position.set(0.68, 5.9, 0);
    twinR.userData.tip = new THREE.Vector3();
    klcc.add(twinR);
    // Menara KL: white shaft and pod rims, a terracotta flare under the pod, dark glass bands that light up at night
    const klShaftMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.6 });
    const klPodMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.4, metalness: 0.2 });
    const klFlareMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.7 });
    const klGlassMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.3, metalness: 0.3 });
    const menara = bukitNanas(bodyMat);
    menara.position.set(3.6, 0, -2.2);
    // Merdeka 118: a faceted glass shell with neon bars along its folds, and a dark slot up the corner under the spire
    const glassMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.25, metalness: 0.55 });
    const merdekaCoreMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.7 });
    const merdekaNeonMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.4 });
    const merdeka = new THREE.Group();
    merdeka.position.set(-3.3, 0, -5);
    merdeka.rotation.y = MERDEKA_TURN;
    // lightning target and crown glow (moved onto the model's own anchors once it loads)
    merdeka.userData.tip = new THREE.Vector3(0, 8.86, 0);
    // Sultan Abdul Samad: brick and cream plaster, red tiles, copper domes; the verandahs and clock light up at night
    const sasWallMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 });
    const sasTrimMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 });
    const sasLightsMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.6 });
    const sasClockMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.4 });
    const sasRoofMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 });
    const sasDomeMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.45, metalness: 0.5 });
    const sas = new THREE.Group();
    sas.position.set(0.08, 0, 2.9);
    sas.rotation.y = 0.12;
    // lightning target (moved onto the model's own anchor once it loads)
    sas.userData.tip = new THREE.Vector3(0, 1.3, 0);
    // the footer views trade the city centre for KLIA and Sepang
    const south = view === "panorama" || view === "flyover" ? buildSouth(glowSprite) : null;
    if (south) {
      scene.add(south.group);
      landmarkLoads.push(...south.loads);
    }
    else scene.add(klcc, menara, merdeka, sas);

    // night glows at the crowns
    const glows = [
      glowSprite(new THREE.Color("#e6eeff"), 1.6),
      glowSprite(new THREE.Color("#e6eeff"), 1.6),
      glowSprite(new THREE.Color("#b9c6ff"), 1.5),
      glowSprite(new THREE.Color("#cfe2ff"), 1.4),
      glowSprite(new THREE.Color("#ffd9a0"), 0.5),
    ];
    glows[2].position.set(3.6, 4.15, -2.1);
    glows[3].position.set(-3.3, 7, -5);
    glows[4].position.set(0.08, 0.95, 3.2);
    let disposed = false;
    if (!south)
      landmarkLoads.push(
        loadLandmark("/models/petronas.glb", METRES, { steel: steelMat, lights: klccLightsMat, tip: tipMat }).then(
          ({ group, anchors }) => {
            if (disposed) return;
            klcc.add(group);
            // klcc sits at the origin, so the anchors are already in world space
            glows[0].position.copy(anchors.crown_L);
            glows[1].position.copy(anchors.crown_R);
            twinR.position.copy(anchors.tip_R);
          },
        ),
        loadLandmark("/models/menara_kl.glb", METRES, {
          concrete: klShaftMat,
          pod: klPodMat,
          flare: klFlareMat,
          lights: klGlassMat,
          tip: tipMat,
        }).then(({ group, anchors }) => {
          if (disposed) return;
          group.position.y = NANAS_TOP;
          menara.add(group);
          menara.userData.tip = anchors.tip.clone().add(group.position);
          menara.updateMatrixWorld();
          glows[2].position.copy(menara.localToWorld(anchors.crown.clone().add(group.position)));
        }),
        loadLandmark("/models/merdeka118.glb", METRES, {
          glass: glassMat,
          core: merdekaCoreMat,
          lights: merdekaNeonMat,
          tip: tipMat,
        }).then(({ group, anchors }) => {
          if (disposed) return;
          merdeka.add(group);
          merdeka.userData.tip = anchors.tip;
          merdeka.updateMatrixWorld();
          glows[3].position.copy(merdeka.localToWorld(anchors.crown.clone()));
        }),
        loadLandmark("/models/sultan_abdul_samad.glb", METRES * SAS_ENLARGE, {
          wall: sasWallMat,
          trim: sasTrimMat,
          lights: sasLightsMat,
          clock: sasClockMat,
          roof: sasRoofMat,
          dome: sasDomeMat,
          tip: tipMat,
        }).then(({ group, anchors }) => {
          if (disposed) return;
          sas.add(group);
          sas.userData.tip = anchors.tip;
          sas.updateMatrixWorld();
          glows[4].position.copy(sas.localToWorld(anchors.crown.clone()));
        }),
      );
    if (south) glows.splice(0, glows.length, ...south.glows);
    // show the scene once every landmark is in; a failed load still reveals the rest of the city
    Promise.allSettled(landmarkLoads).then((results) => {
      if (disposed) return;
      results.forEach((r) => r.status === "rejected" && console.warn("landmark failed to load", r.reason));
      renderer.domElement.style.opacity = "1";
    });
    // dev only: sliders for the hand-placed pieces of the footer scene (lil-gui loads on demand)
    let gui: { destroy(): void } | null = null;
    if (south && import.meta.env.DEV)
      import("lil-gui").then(({ default: GUI }) => {
        if (disposed) return;
        const g = new GUI({ title: "Tweak footer scene" });
        g.domElement.style.top = "64px"; // below the sticky nav
        south.addTweaks(g);
        g.close();
        gui = g;
      });
    // landmarks and vehicles in the footer scene carry their own lights
    const loose = glows.filter((g) => !g.parent);
    if (loose.length) scene.add(...loose);

    // filler city, deterministic-ish so it doesn't reshuffle on every mount
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < (south ? 0 : 70); i++) {
      const x = (rnd() - 0.5) * 14,
        z = -5 + rnd() * 7.5;
      if (Math.abs(x) < 1.7 && z > -1.5) continue; // keep KLCC clear
      if (Math.hypot(x + 3.3, z + 5) < 1.1) continue; // and Merdeka 118
      if (Math.hypot(x - 3.6, z + 2.2) < 1.3) continue; // and the hill
      if (Math.abs(x + 0.6) < 2.6 && z > 1.6) continue; // and Dataran Merdeka
      const h = 0.3 + rnd() ** 2 * 2.4;
      const b = new THREE.Mesh(box, fillerMat);
      b.scale.set(0.3 + rnd() * 0.6, h, 0.3 + rnd() * 0.6);
      b.position.set(x, h / 2, z);
      scene.add(b);
    }
    const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 64), groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // rooftop view: a building in the foreground with someone standing on it
    const roofMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 });
    const personMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.7 });
    const shirtMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.7 });
    if (view === "rooftop") {
      const roof = new THREE.Group();
      const block = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 2.2), roofMat);
      block.position.y = 1.2;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.12, 0.12), roofMat);
      ledge.position.set(0, 2.46, -1.05);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 8), roofMat);
      tank.position.set(0.8, 2.6, 0.5);
      const person = figure(personMat, shirtMat);
      person.position.set(-0.25, 2.4, -0.55);
      person.rotation.y = 0.5;
      person.scale.setScalar(0.85);
      roof.add(block, ledge, tank, person);
      roof.position.set(2.3, 0, 7.2);
      scene.add(roof);
      // the loader is only fetched for this view; without a model the placeholder stays
      import("three/examples/jsm/loaders/GLTFLoader.js").then(({ GLTFLoader }) =>
        new GLTFLoader().load(
          "/me.glb",
          (gltf) => {
            const me = gltf.scene;
            const size = new THREE.Box3().setFromObject(me).getSize(new THREE.Vector3());
            me.scale.setScalar(0.85 / Math.max(size.y, 0.001));
            me.position.copy(person.position);
            me.rotation.y = person.rotation.y;
            roof.remove(person);
            roof.add(me);
          },
          undefined,
          () => {},
        ),
      );
    }

    // clouds: clusters of squashed icosahedrons
    const cloudMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1, transparent: true, opacity: 0.92 });
    const clouds = new THREE.Group();
    const ico = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < 7; i++) {
      const cl = new THREE.Group();
      for (let j = 0; j < 5; j++) {
        const p = new THREE.Mesh(ico, cloudMat);
        const s = 0.5 + rnd() * 0.6;
        p.scale.set(s * 1.4, s * 0.6, s);
        p.position.set((rnd() - 0.5) * 2.2, rnd() * 0.3, (rnd() - 0.5) * 0.8);
        cl.add(p);
      }
      cl.position.set(-8 + i * 2.6, 5.4 + rnd() * 1.2, -2.5 + rnd() * 2.5);
      cl.userData.speed = 0.15 + rnd() * 0.2;
      clouds.add(cl);
    }
    scene.add(clouds);

    // rain inside the scene
    const MAX_DROPS = 900;
    const rainPos = new Float32Array(MAX_DROPS * 6);
    for (let i = 0; i < MAX_DROPS; i++) {
      const x = (rnd() - 0.5) * 14,
        y = rnd() * 9,
        z = (rnd() - 0.5) * 8;
      rainPos.set([x, y, z, x - 0.05, y - 0.35, z], i * 6);
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.35 });
    const rain = new THREE.LineSegments(rainGeo, rainMat);
    scene.add(rain);

    // lightning bolt: jagged line from the clouds to a landmark tip
    const boltMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
    const bolt = new THREE.Line(new THREE.BufferGeometry(), boltMat);
    scene.add(bolt);
    let boltUntil = 0;
    const strike = () => {
      const r = rnd();
      const target = south ? south.targets[r < 0.6 ? 0 : 1] : r < 0.4 ? merdeka : r < 0.65 ? twinR : r < 0.9 ? menara : sas;
      const tip = target.localToWorld(target.userData.tip.clone());
      const pts: THREE.Vector3[] = [];
      for (let k = 0, y = 9.5; y > tip.y; k++, y -= 0.45 + rnd() * 0.35)
        pts.push(new THREE.Vector3(tip.x + (k === 0 ? 0 : (rnd() - 0.5) * 0.8), y, tip.z));
      pts.push(tip);
      bolt.geometry.dispose();
      bolt.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      flash.position.set(tip.x, tip.y + 1.5, tip.z + 1);
      boltUntil = performance.now() + 260;
    };
    window.addEventListener("wx:strike", strike);

    let state = recipe("cloudy", "afternoon");
    let mode: Condition = "cloudy";
    const apply = (c: Condition, p: Phase) => {
      mode = c;
      state = recipe(c, p);
      const dark = DARKNESS[p];
      const bg = cssColor("--color-bg"),
        text = cssColor("--color-text"),
        accent = cssColor("--color-accent");
      (scene.fog as THREE.FogExp2).color.copy(c === "haze" ? bg.clone().lerp(new THREE.Color("#9c7a48"), 0.12) : bg);
      // the footer scene is seen from further away, so it gets thinner fog to stay legible
      (scene.fog as THREE.FogExp2).density = state.fog * (south ? 0.45 : 1);
      hemi.color.copy(bg.clone().lerp(new THREE.Color(0xffffff), 0.6));
      hemi.groundColor.copy(bg);
      hemi.intensity = state.hemi;
      sun.color.set(state.sunColor);
      sun.intensity = state.sun;
      sun.position.set(...state.sunPos);
      // haze needs more contrast so the outline survives the fog
      const k = c === "haze" ? 1.7 : 1;
      bodyMat.color.copy(bg.clone().lerp(text, 0.28 * k));
      steelMat.color.copy(bg.clone().lerp(text, Math.min(0.62 * k, 0.8)));
      // Petronas: steel bands and ledges over a glass core that lights up after dark
      klccLightsMat.color.copy(bg.clone().lerp(text, 0.42 * k).lerp(new THREE.Color("#8fb4d8"), 0.2));
      klccLightsMat.emissive.set("#eef2ff");
      klccLightsMat.emissiveIntensity = state.windows * 0.85;
      glassMat.color.copy(bg.clone().lerp(text, 0.5 * k).lerp(new THREE.Color("#8fb4d8"), 0.25));
      klShaftMat.color.copy(bg.clone().lerp(text, 0.3 * k).lerp(new THREE.Color("#f2f2ef"), 0.15));
      klPodMat.color.copy(bg.clone().lerp(text, 0.38 * k).lerp(new THREE.Color("#f2f2ef"), 0.15));
      klFlareMat.color.copy(bg.clone().lerp(text, 0.35 * k).lerp(new THREE.Color("#c8724f"), 0.7));
      klGlassMat.color.copy(text.clone().lerp(new THREE.Color("#2a3340"), 0.4));
      fillerMat.color.copy(bg.clone().lerp(text, 0.18 * k));
      fillerMat.emissiveIntensity = state.windows * 1.4;
      fillerMat.emissive.copy(accent.clone().lerp(new THREE.Color("#ffd9a0"), 0.6));
      tipMat.color.copy(accent);
      tipMat.emissive.copy(accent);
      tipMat.emissiveIntensity = 0.15 + 1.05 * dark;
      // night: Petronas glows silver, Menara KL's pod lights up, Merdeka's glass catches a cool glow
      steelMat.emissive.set("#dfe7ff");
      steelMat.emissiveIntensity = 0.55 * dark;
      klShaftMat.emissive.set("#cdd6ff");
      klShaftMat.emissiveIntensity = 0.25 * dark;
      klPodMat.emissive.set("#cdd6ff");
      klPodMat.emissiveIntensity = 0.3 * dark;
      klGlassMat.emissive.copy(accent.clone().lerp(new THREE.Color("#b8c4ff"), 0.55));
      klGlassMat.emissiveIntensity = state.windows * 1.5;
      glassMat.emissive.set("#a9c8f0");
      glassMat.emissiveIntensity = 0.2 * dark;
      merdekaCoreMat.color.copy(glassMat.color).lerp(new THREE.Color("#141c28"), 0.65);
      // Merdeka's fold lines: pale seams by day, a neon grid after dark
      merdekaNeonMat.color.copy(bg.clone().lerp(text, 0.75 * k).lerp(new THREE.Color("#dbe8ff"), 0.3));
      merdekaNeonMat.emissive.copy(accent.clone().lerp(new THREE.Color("#ffffff"), 0.35));
      merdekaNeonMat.emissiveIntensity = state.windows * 1.6;
      // Sultan Abdul Samad: floodlit warm at night, with lamplight in the verandahs
      sasWallMat.color.copy(bg.clone().lerp(text, 0.3 * k).lerp(new THREE.Color("#c98b5f"), 0.4));
      sasTrimMat.color.copy(bg.clone().lerp(text, 0.5 * k).lerp(new THREE.Color("#ecdcc0"), 0.5));
      sasLightsMat.color.copy(bg.clone().lerp(new THREE.Color("#2a1d16"), 0.8));
      sasClockMat.color.copy(text.clone().lerp(new THREE.Color("#fff8e6"), 0.6));
      sasRoofMat.color.copy(bg.clone().lerp(text, 0.25 * k).lerp(new THREE.Color("#a8432e"), 0.5));
      sasDomeMat.color.copy(bg.clone().lerp(text, 0.3 * k).lerp(new THREE.Color("#b5653c"), 0.6));
      sasWallMat.emissive.set("#ffb874");
      sasWallMat.emissiveIntensity = 0.12 * dark;
      sasTrimMat.emissive.set("#ffcf8f");
      sasTrimMat.emissiveIntensity = 0.25 * dark;
      sasLightsMat.emissive.set("#ffb45e");
      sasLightsMat.emissiveIntensity = state.windows * 0.9;
      sasClockMat.emissive.set("#fff0cc");
      sasClockMat.emissiveIntensity = 0.5 * dark;
      sasDomeMat.emissive.set("#ff9a5a");
      sasDomeMat.emissiveIntensity = 0.35 * dark;
      glows.forEach((g) => {
        g.visible = dark > 0;
        g.material.opacity = dark * dark; // barely there at dawn
      });
      south?.retheme(bg, text, accent, dark, k);
      groundMat.color.copy(bg.clone().lerp(text, 0.08));
      roofMat.color.copy(bg.clone().lerp(text, 0.22 * k));
      personMat.color.copy(bg.clone().lerp(text, 0.75));
      shirtMat.color.copy(accent);
      shirtMat.emissive.copy(accent);
      shirtMat.emissiveIntensity = 0.35 * dark;
      cloudMat.color.copy(
        bg.clone().lerp(text, state.clouds === "light" ? 0.55 : state.clouds === "dark" ? 0.32 : 0.22),
      );
      clouds.visible = state.clouds !== "none";
      rainMat.color.copy(text);
      rainGeo.setDrawRange(0, state.rain * 2);
      rain.visible = state.rain > 0;
    };
    applyRef.current = apply;

    const resize = () => {
      const { width, height } = el.getBoundingClientRect();
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let mx = 0,
      my = 0;
    const onMove = (e: PointerEvent) => {
      mx = (e.clientX / window.innerWidth - 0.5) * 2;
      my = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove);

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(el);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let raf = 0,
      last = performance.now(),
      camX = 0,
      camY = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      camX += ((reduce ? 0 : Math.sin(t * 0.08) * 1.4) + mx * 1.1 - camX) * 0.04;
      camY += (my * -0.5 - camY) * 0.04;
      if (view === "hero") {
        camera.position.set(camX, 3 + camY, 16);
        camera.lookAt(0.4, 3.5, -1);
      } else if (view === "rooftop") {
        camera.position.set(4.2 + camX * 0.5, 4 + camY * 0.4, 11.8);
        camera.lookAt(-1.6, 3.4, -1);
      } else {
        // wide strips: keep ~24 units of KLIA + Sepang across whatever the aspect is
        const fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(12 / (18 * camera.aspect))), 18, 44);
        if (Math.abs(camera.fov - fov) > 0.1) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
        // flyover: aerial while the footer enters, street level once you reach the bottom of the page
        const r = el.getBoundingClientRect();
        const f = view === "flyover" && !reduce ? 1 - Math.min(1, Math.max(0, (window.innerHeight - r.top) / r.height)) : 0;
        const k = f * f * (3 - 2 * f);
        // raised three-quarter view: high enough to read the circuit and the terminal roof
        camera.position.set(camX * 1.2, THREE.MathUtils.lerp(8.5, 17, k) + camY * 0.4, THREE.MathUtils.lerp(15, 9, k));
        camera.lookAt(0, 0, THREE.MathUtils.lerp(-1.6, -2, k));
      }

      south?.animate(reduce ? 4 : t);
      if (clouds.visible)
        clouds.children.forEach((cl) => {
          cl.position.x += cl.userData.speed * dt;
          if (cl.position.x > 9) cl.position.x = -9;
        });
      if (rain.visible && !reduce) {
        const fall = (mode === "storm" ? 11 : 7) * dt;
        for (let i = 0; i < state.rain; i++) {
          const o = i * 6;
          rainPos[o + 1] -= fall;
          rainPos[o + 4] -= fall;
          if (rainPos[o + 4] < 0) {
            rainPos[o + 1] += 9;
            rainPos[o + 4] += 9;
          }
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
      const striking = now < boltUntil;
      boltMat.opacity = striking ? 1 : 0;
      flash.intensity = striking ? 60 * (0.5 + 0.5 * Math.sin(now / 15)) : 0;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("wx:strike", strike);
      disposed = true;
      gui?.destroy();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, [view]);

  useEffect(() => {
    applyRef.current(cond, phase);
  }, [cond, phase]);

  return <div ref={host} style={{ width: "100%", height: "100%" }} aria-hidden />;
}
