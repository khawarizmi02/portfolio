// The six parts of a KL day. Dawn and dusk follow the live sunrise and sunset; the rest follow the KL clock.
export type Phase = "dawn" | "morning" | "afternoon" | "dusk" | "night" | "midnight";
export const PHASES: Phase[] = ["dawn", "morning", "afternoon", "dusk", "night", "midnight"];

// Minutes after midnight. KL sits near the equator, so these stay within about 20 minutes all year.
export const DEFAULT_SUN = { sunrise: 7 * 60 + 10, sunset: 19 * 60 + 15 };
const TWILIGHT = 40; // minutes either side of sunrise and sunset
const NOON = 12 * 60;

export function phaseAt(minutes: number, { sunrise, sunset } = DEFAULT_SUN): Phase {
  if (minutes < sunrise - TWILIGHT) return "midnight";
  if (minutes < sunrise + TWILIGHT) return "dawn";
  if (minutes < NOON) return "morning";
  if (minutes < sunset - TWILIGHT) return "afternoon";
  if (minutes < sunset + TWILIGHT) return "dusk";
  return "night";
}

// "2026-12-25T07:14" → 434
export const minutesOf = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));

export function klMinutes(now = new Date()) {
  const [h, m] = now
    .toLocaleTimeString("en-GB", { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit" })
    .split(":")
    .map(Number);
  return h * 60 + m;
}

export const sunIsUp = (p: Phase) => p === "dawn" || p === "morning" || p === "afternoon";

// How far the 3D scenes have turned from daylight (0) to full night (1): drives floodlights, glows and lamps.
export const DARKNESS: Record<Phase, number> = { dawn: 0.3, morning: 0, afternoon: 0, dusk: 0.75, night: 1, midnight: 1 };
