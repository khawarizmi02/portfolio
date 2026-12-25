// Makes a card behave like a pane of glass in the current KL weather: water runs down it (rain), its rim catches
// lightning (storm), sun or moonlight (clear), clouds shade it (cloudy) and dust settles on it (haze).
// Put it last inside a card that is `position: relative` and clips its overflow. Mark the card's text block with
// `data-glass-text` so drops and dust stay light there, or pass `overText` when the whole card is text.
import { useEffect, useRef } from "react";
import { useWeather } from "./WeatherProvider";
import { paletteFor } from "./palettes";
import { dustPainter, rainPainter, type Painter } from "./glassCanvas";
import "./cardGlass.css";

export function CardGlass({ overText = false }: { overText?: boolean }) {
  const { cond, phase, pending } = useWeather();
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const rim = useRef<HTMLDivElement>(null);
  const light = paletteFor(cond, phase).mode === "light";
  const wet = cond === "rain" || cond === "storm";
  const night = phase === "night" || phase === "midnight";

  // Animate only while the card is on screen. Cards further right start later, so a cloud or a glint of sun
  // crosses the row from one card to the next.
  useEffect(() => {
    const el = root.current!;
    el.style.setProperty("--glass-lag", (el.getBoundingClientRect().left / window.innerWidth).toFixed(2));
    const io = new IntersectionObserver(([e]) => el.toggleAttribute("data-visible", e.isIntersecting));
    io.observe(el);
    // where the text starts, so sun and shade can soften over it
    const text = el.parentElement!.querySelector<HTMLElement>("[data-glass-text]");
    const size = new ResizeObserver(() => {
      if (overText || text) el.style.setProperty("--glass-text-top", `${overText ? 0 : text!.offsetTop}px`);
    });
    size.observe(el);
    return () => {
      io.disconnect();
      size.disconnect();
    };
  }, [pending, overText]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const el = root.current!;
    const card = el.parentElement!;
    const ctx = cv.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let painter: Painter | null = null;
    let raf = 0;
    let last = 0;
    let visible = false;

    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      raf = painter!.frame(dt) ? requestAnimationFrame(loop) : 0;
    };
    const wake = () => {
      if (raf || !visible || !painter || reduce) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    const rest = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const size = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = w * dpr;
      cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const text = card.querySelector<HTMLElement>("[data-glass-text]");
      const pane = { ctx, w, h, textTop: overText ? 0 : text ? text.offsetTop : h };
      painter = wet ? rainPainter(pane, cond === "storm") : dustPainter(pane, light);
      painter.still();
      wake();
    });
    size.observe(el);

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) wake();
      else rest();
    });
    io.observe(el);

    // the glass ignores the pointer so links keep working; the card reports it instead
    const move = (e: PointerEvent) => {
      if (!painter?.wipe) return;
      const r = el.getBoundingClientRect();
      painter.wipe(((e.clientX - r.left) / r.width) * el.clientWidth, ((e.clientY - r.top) / r.height) * el.clientHeight);
      wake();
    };
    card.addEventListener("pointermove", move);

    return () => {
      rest();
      size.disconnect();
      io.disconnect();
      card.removeEventListener("pointermove", move);
    };
  }, [cond, wet, light, pending, overText]);

  // the same strike that lights the sky and the 3D skyline
  useEffect(() => {
    if (cond !== "storm") return;
    const flash = () =>
      rim.current?.animate(
        [
          { opacity: 1, offset: 0 },
          { opacity: 0.25, offset: 0.12 },
          { opacity: 0.8, offset: 0.2 },
          { opacity: 0, offset: 1 },
        ],
        { duration: 900, easing: "ease-out" },
      );
    window.addEventListener("wx:strike", flash);
    return () => window.removeEventListener("wx:strike", flash);
  }, [cond, pending]);

  // no reading yet: a plain card rather than a guess
  if (pending) return <div ref={root} className="wx-glass" aria-hidden />;

  return (
    <div ref={root} className="wx-glass" data-cond={cond} data-night={night || undefined} aria-hidden>
      {(wet || cond === "haze") && <canvas ref={canvas} />}
      {cond === "storm" && <div ref={rim} className="wx-glass-rim" />}
      {cond === "cloudy" && <div className="wx-glass-cloud" />}
      {cond === "clear" && <div className={night ? "wx-glass-moon" : "wx-glass-sun"} data-phase={phase} />}
    </div>
  );
}
