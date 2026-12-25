// Themes the whole site from live Kuala Lumpur weather: picks a mood (clear / cloudy / rain / storm / haze) and
// a time of day (dawn to midnight, from the KL clock and live sunrise/sunset), then writes the matching palette and heading typography onto :root as Nocturne tokens.
// Preview any weather with ?wx=clear|cloudy|rain|storm|haze and ?tod=dawn|morning|afternoon|dusk|night|midnight.
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CONDITIONS, classify, useKLWeather, type Condition, type KLWeather } from "./useKLWeather";
import { MOODS, MOOD_FONTS_URL, paletteFor, paletteTokens } from "./palettes";
import { PHASES, klMinutes, phaseAt, type Phase } from "./phases";
import { AtmosphereLayer } from "./Atmosphere";
import { RainSplash } from "./RainSplash";
import "./weather.css";

type WeatherState = {
  cond: Condition;
  phase: Phase;
  live: KLWeather | null;
  // true until the first reading (or cache) arrives; the hero shows neutral copy meanwhile
  pending: boolean;
  simulated: boolean;
};

const WeatherCtx = createContext<WeatherState | null>(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useWeather = () => useContext(WeatherCtx)!;

function override() {
  const p = new URLSearchParams(window.location.search);
  const wx = p.get("wx") as Condition | null;
  const tod = p.get("tod") as Phase | null;
  return {
    cond: wx && CONDITIONS.includes(wx) ? wx : null,
    phase: tod && PHASES.includes(tod) ? tod : null,
  };
}

// Re-read once a minute, so an open page moves from one phase to the next.
function useKLMinutes() {
  const [minutes, setMinutes] = useState(() => klMinutes());
  useEffect(() => {
    const t = setInterval(() => setMinutes(klMinutes()), 60_000);
    return () => clearInterval(t);
  }, []);
  return minutes;
}

export function WeatherProvider({ children }: { children: React.ReactNode }) {
  const { data: live, error } = useKLWeather();
  const [forced] = useState(override);

  const cond = forced.cond ?? (live ? classify(live.code, live.aqi) : "cloudy");
  const minutes = useKLMinutes();
  const phase = forced.phase ?? phaseAt(minutes, live?.sun);
  const pending = !live && !error && forced.cond == null;

  const applied = useRef<string[]>([]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    applied.current.forEach((k) => root.style.removeProperty(k));
    const tokens = { ...paletteTokens(cond, phase), ...MOODS[cond].tokens };
    Object.entries(tokens).forEach(([k, v]) => root.style.setProperty(k, v));
    applied.current = Object.keys(tokens);
    root.dataset.themeMode = paletteFor(cond, phase).mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tokens["--color-bg"]);
  }, [cond, phase]);

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = MOOD_FONTS_URL;
    document.head.append(link);
    return () => link.remove();
  }, []);

  const value = useMemo(
    () => ({ cond, phase, live, pending, simulated: forced.cond != null || forced.phase != null }),
    [cond, phase, live, pending, forced],
  );

  return (
    <WeatherCtx.Provider value={value}>
      <AtmosphereLayer cond={cond} phase={phase} />
      {(cond === "rain" || cond === "storm") && (
        <RainSplash storm={cond === "storm"} light={paletteFor(cond, phase).mode === "light"} />
      )}
      {children}
    </WeatherCtx.Provider>
  );
}
