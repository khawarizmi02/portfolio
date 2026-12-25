import type { Condition } from "./useKLWeather";
import { sunIsUp, type Phase } from "./phases";

const ICONS: Record<Condition, [day: string, night: string]> = {
  clear: ["ph-sun", "ph-moon-stars"],
  cloudy: ["ph-cloud-sun", "ph-cloud-moon"],
  rain: ["ph-cloud-rain", "ph-cloud-rain"],
  storm: ["ph-cloud-lightning", "ph-cloud-lightning"],
  haze: ["ph-cloud-fog", "ph-cloud-fog"],
};

export const iconFor = (c: Condition, phase: Phase) =>
  c === "clear" && (phase === "dawn" || phase === "dusk") ? "ph-sun-horizon" : ICONS[c][sunIsUp(phase) ? 0 : 1];

export const KICKERS: Record<Condition, string> = {
  clear: "Good day to ship.",
  cloudy: "Deploys still clear.",
  rain: "Perfect weather to ship.",
  storm: "Servers still up.",
  haze: "The code isn't hazy.",
};

const CLEAR_HEADLINES: Record<Phase, string> = {
  dawn: "Sunrise over KL.",
  morning: "Bright morning in KL.",
  afternoon: "Sun's blazing over KL.",
  dusk: "Sunset over KL.",
  night: "Clear skies over KL tonight.",
  midnight: "Clear midnight over KL.",
};
const ADJECTIVES = { cloudy: "Cloudy", rain: "Rainy", storm: "Stormy", haze: "Hazy" };

export const headlineFor = (c: Condition, phase: Phase) =>
  c === "clear" ? CLEAR_HEADLINES[phase] : `${ADJECTIVES[c]} ${phase} in KL.`;

// Malay first, then English, shown on the weather card
const MALAY_PHASE: Record<Phase, string> = {
  dawn: "subuh",
  morning: "pagi",
  afternoon: "petang",
  dusk: "senja",
  night: "malam",
  midnight: "tengah malam",
};
const MOOD_NAMES: Record<Condition, [malay: string, english: string]> = {
  clear: ["Cerah", "clear"],
  cloudy: ["Mendung", "cloudy"],
  rain: ["Hujan", "rainy"],
  storm: ["Ribut", "stormy"],
  haze: ["Jerebu", "hazy"],
};
export const labelFor = (c: Condition, phase: Phase) =>
  `${MOOD_NAMES[c][0]} ${MALAY_PHASE[phase]} · ${MOOD_NAMES[c][1]} ${phase}`;
