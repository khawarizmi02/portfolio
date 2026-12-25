// One palette per KL weather mood × time of day, plus per-mood heading typography and corner radius.
// Every value overrides a Nocturne token, so components only ever read var(--color-*) and friends.
import type { Condition } from "./useKLWeather";
import type { Phase } from "./phases";

type Lch = [l: number, c: number, h: number];
type Spec = {
  mode: "dark" | "light";
  bg: Lch;
  surface: Lch;
  text: Lch;
  hue: number; // neutral tint hue
  accent: Lch;
  accent2: Lch;
  section: Lch;
  glow: Lch;
};

const ok = (l: number, c: number, h: number) => `oklch(${l} ${c} ${h})`;

const PALETTES: Record<Condition, { day: Spec; night: Spec }> = {
  clear: {
    day: {
      mode: "light",
      bg: [0.97, 0.025, 85],
      surface: [0.995, 0.012, 85],
      text: [0.22, 0.03, 50],
      hue: 70,
      accent: [0.6, 0.18, 42],
      accent2: [0.62, 0.15, 20],
      section: [0.9, 0.07, 78],
      glow: [0.95, 0.11, 95],
    },
    night: {
      mode: "dark",
      bg: [0.18, 0.045, 268],
      surface: [0.23, 0.045, 268],
      text: [0.94, 0.01, 90],
      hue: 268,
      accent: [0.84, 0.12, 88],
      accent2: [0.78, 0.08, 250],
      section: [0.25, 0.075, 272],
      glow: [0.33, 0.1, 275],
    },
  },
  cloudy: {
    day: {
      mode: "light",
      bg: [0.93, 0.012, 240],
      surface: [0.965, 0.008, 240],
      text: [0.24, 0.02, 250],
      hue: 240,
      accent: [0.5, 0.1, 238],
      accent2: [0.55, 0.06, 200],
      section: [0.86, 0.025, 238],
      glow: [0.92, 0.035, 220],
    },
    night: {
      mode: "dark",
      bg: [0.2, 0.012, 240],
      surface: [0.25, 0.012, 240],
      text: [0.92, 0.008, 240],
      hue: 240,
      accent: [0.78, 0.08, 195],
      accent2: [0.72, 0.05, 240],
      section: [0.26, 0.025, 225],
      glow: [0.33, 0.04, 210],
    },
  },
  rain: {
    day: {
      mode: "light",
      bg: [0.88, 0.022, 185],
      surface: [0.925, 0.016, 185],
      text: [0.23, 0.03, 195],
      hue: 190,
      accent: [0.45, 0.09, 180],
      accent2: [0.48, 0.08, 225],
      section: [0.81, 0.035, 190],
      glow: [0.88, 0.045, 175],
    },
    night: {
      mode: "dark",
      bg: [0.165, 0.03, 210],
      surface: [0.21, 0.03, 210],
      text: [0.93, 0.01, 200],
      hue: 210,
      accent: [0.8, 0.11, 185],
      accent2: [0.72, 0.08, 230],
      section: [0.22, 0.05, 215],
      glow: [0.3, 0.08, 200],
    },
  },
  storm: {
    day: {
      mode: "light",
      bg: [0.82, 0.028, 288],
      surface: [0.87, 0.022, 288],
      text: [0.21, 0.04, 288],
      hue: 288,
      accent: [0.42, 0.17, 295],
      accent2: [0.45, 0.12, 330],
      section: [0.75, 0.05, 290],
      glow: [0.85, 0.07, 300],
    },
    night: {
      mode: "dark",
      bg: [0.15, 0.04, 285],
      surface: [0.2, 0.045, 285],
      text: [0.94, 0.01, 285],
      hue: 285,
      accent: [0.9, 0.17, 105],
      accent2: [0.68, 0.17, 305],
      section: [0.21, 0.08, 290],
      glow: [0.32, 0.14, 300],
    },
  },
  haze: {
    day: {
      mode: "light",
      bg: [0.84, 0.04, 72],
      surface: [0.88, 0.035, 72],
      text: [0.28, 0.035, 55],
      hue: 65,
      accent: [0.5, 0.11, 48],
      accent2: [0.52, 0.07, 80],
      section: [0.78, 0.055, 65],
      glow: [0.86, 0.07, 80],
    },
    night: {
      mode: "dark",
      bg: [0.22, 0.025, 60],
      surface: [0.27, 0.025, 60],
      text: [0.88, 0.025, 75],
      hue: 60,
      accent: [0.74, 0.11, 62],
      accent2: [0.68, 0.06, 40],
      section: [0.27, 0.035, 55],
      glow: [0.34, 0.06, 60],
    },
  },
};

type Tint = Pick<Spec, "bg" | "surface" | "accent" | "section" | "glow">;
const TINTS: Record<"dawn" | "morning" | "dusk", Tint> = {
  // peach and rose
  dawn: { bg: [0.93, 0.035, 30], surface: [0.965, 0.022, 35], accent: [0.52, 0.15, 12], section: [0.87, 0.07, 20], glow: [0.93, 0.09, 65] },
  // cool, washed blue
  morning: { bg: [0.97, 0.02, 215], surface: [0.99, 0.01, 215], accent: [0.55, 0.15, 45], section: [0.91, 0.05, 220], glow: [0.96, 0.07, 100] },
  // plum sky with an orange horizon
  dusk: { bg: [0.27, 0.065, 325], surface: [0.32, 0.065, 328], accent: [0.8, 0.14, 52], section: [0.36, 0.105, 15], glow: [0.52, 0.15, 42] },
};
// Rain and storms hide most of the sky's colour, so they take less of the tint.
const TINT_STRENGTH: Record<Condition, number> = { clear: 1, cloudy: 0.55, rain: 0.4, storm: 0.35, haze: 0.5 };

// Mixes in OKLab so hues never swing the long way round the wheel.
function mix(a: Lch, b: Lch, t: number): Lch {
  const rad = Math.PI / 180;
  const x = a[1] * Math.cos(a[2] * rad) * (1 - t) + b[1] * Math.cos(b[2] * rad) * t;
  const y = a[1] * Math.sin(a[2] * rad) * (1 - t) + b[1] * Math.sin(b[2] * rad) * t;
  const h = (Math.atan2(y, x) / rad + 360) % 360;
  return [+(a[0] * (1 - t) + b[0] * t).toFixed(3), +Math.hypot(x, y).toFixed(3), +h.toFixed(1)];
}

// Afternoon and night are the hand-picked palettes. Dawn and morning tint the day one, dusk tints the night one,
// and midnight is the night one turned down.
export function paletteFor(cond: Condition, phase: Phase): Spec {
  const { day, night } = PALETTES[cond];
  if (phase === "afternoon") return day;
  if (phase === "night") return night;
  if (phase === "midnight") {
    const dim = ([l, c, h]: Lch): Lch => [+(l * 0.74).toFixed(3), +(c * 0.85).toFixed(3), h];
    return { ...night, bg: dim(night.bg), surface: dim(night.surface), section: dim(night.section), glow: dim(night.glow) };
  }
  const base = phase === "dusk" ? night : day;
  const tint = TINTS[phase];
  const t = TINT_STRENGTH[cond];
  const bg = mix(base.bg, tint.bg, t);
  return {
    ...base,
    bg,
    surface: mix(base.surface, tint.surface, t),
    accent: mix(base.accent, tint.accent, t),
    section: mix(base.section, tint.section, t),
    glow: mix(base.glow, tint.glow, t),
    hue: bg[2],
  };
}

// 100 → 900. Dark themes: light-to-dark (tokens like neutral-400 are muted text on a dark bg).
// Light themes flip the ramp so the same tokens stay readable on a light bg.
const L_DARK = [0.97, 0.92, 0.86, 0.77, 0.67, 0.56, 0.46, 0.36, 0.27];
const L_LIGHT = [0.22, 0.3, 0.38, 0.46, 0.55, 0.66, 0.76, 0.86, 0.93];
const C_SHAPE = [0.15, 0.3, 0.55, 0.85, 1, 0.95, 0.8, 0.6, 0.45];

// Light themes with a mid-tone sky (haze, rain, storm) darken the text half of the ramp to keep its contrast.
function ramp(name: string, h: number, c: number, { mode, bg }: Spec) {
  const sink = mode === "light" ? Math.max(0, 0.93 - bg[0]) : 0;
  const ls = mode === "dark" ? L_DARK : L_LIGHT.map((l, i) => +(i < 5 ? l - sink * ((i + 1) / 5) * 1.2 : l).toFixed(3));
  const out: Record<string, string> = {};
  ls.forEach((l, i) => (out[`--color-${name}-${(i + 1) * 100}`] = ok(l, +(c * C_SHAPE[i]).toFixed(3), h)));
  return out;
}

export function paletteTokens(cond: Condition, phase: Phase): Record<string, string> {
  const p = paletteFor(cond, phase);
  return {
    "--color-bg": ok(...p.bg),
    "--color-surface": ok(...p.surface),
    "--color-text": ok(...p.text),
    "--color-accent": ok(...p.accent),
    "--color-accent-2": ok(...p.accent2),
    "--color-divider": `color-mix(in oklch, ${ok(...p.text)} 16%, transparent)`,
    "--color-section": ok(...p.section),
    "--color-section-glow": ok(...p.glow),
    ...ramp("neutral", p.hue, 0.025, p),
    ...ramp("accent", p.accent[2], p.accent[1], p),
    ...ramp("accent-2", p.accent2[2], p.accent2[1], p),
    "--shadow-sm": "0 0 0 1px var(--color-neutral-800)",
    "--shadow-md": `0 0 0 1px var(--color-neutral-700), 0 6px 18px rgba(0,0,0,${p.mode === "dark" ? 0.55 : 0.12})`,
    "--shadow-lg": `0 0 0 1px var(--color-neutral-500), 0 16px 40px rgba(0,0,0,${p.mode === "dark" ? 0.65 : 0.18})`,
  };
}

// Weather changes the shape of the design too: heading typeface, weight, and corner radius.
export const MOODS: Record<Condition, { tokens: Record<string, string> }> = {
  clear: {
    tokens: {
      "--font-heading": "'Fraunces', Georgia, serif",
      "--font-heading-weight": "600",
      "--radius-sm": "10px",
      "--radius-md": "18px",
      "--radius-lg": "28px",
    },
  },
  cloudy: {
    tokens: {
      "--font-heading": "'DM Sans', system-ui, sans-serif",
      "--font-heading-weight": "500",
      "--radius-sm": "6px",
      "--radius-md": "12px",
      "--radius-lg": "18px",
    },
  },
  rain: {
    tokens: {
      "--font-heading": "'Bricolage Grotesque', system-ui, sans-serif",
      "--font-heading-weight": "600",
      "--radius-sm": "12px",
      "--radius-md": "20px",
      "--radius-lg": "32px",
    },
  },
  storm: {
    tokens: {
      "--font-heading": "'Space Grotesk', system-ui, sans-serif",
      "--font-heading-weight": "700",
      "--radius-sm": "0px",
      "--radius-md": "0px",
      "--radius-lg": "0px",
    },
  },
  haze: {
    tokens: {
      "--font-heading": "'IBM Plex Mono', ui-monospace, monospace",
      "--font-heading-weight": "500",
      "--radius-sm": "2px",
      "--radius-md": "4px",
      "--radius-lg": "6px",
    },
  },
};

export const MOOD_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600&family=DM+Sans:wght@400;500;600&family=Bricolage+Grotesque:wght@400;600&family=Space+Grotesk:wght@400;500;700&family=IBM+Plex+Mono:wght@400;500&display=swap";
