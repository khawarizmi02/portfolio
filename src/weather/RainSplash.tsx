// Rain bouncing off the top edge of every card that carries a CardGlass. One canvas over the page draws them all,
// because the cards clip whatever leaves their own box.
import { useEffect, useRef } from "react";

// x and y are measured from the card's top-left corner, so splashes stay on their card while the page scrolls
type Bit = { card: Element; x: number; y: number; vx: number; vy: number; r: number; bounced: boolean };
type Puddle = { card: Element; x: number; r: number; age: number };

const GRAVITY = 420; // px/s²
const PUDDLE_LIFE = 0.45;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function RainSplash({ storm, light }: { storm: boolean; light: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    const cards = document.getElementsByClassName("wx-glass"); // live: follows cards as they come and go
    const color = light ? "62,96,124" : "214,234,250";
    const hitsPerPx = (storm ? 0.075 : 0.045) * (window.innerWidth < 640 ? 0.8 : 1); // per second
    let bits: Bit[] = [];
    let puddles: Puddle[] = [];
    let raf = 0;
    let last = performance.now();

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = window.innerWidth * dpr;
      cv.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const hit = (card: Element, width: number) => {
      const x = rand(18, width - 18); // clear of the rounded corners
      const force = rand(0.6, 1) * (storm ? 1.25 : 1);
      puddles.push({ card, x, r: rand(2.5, 5) * force, age: 0 });
      for (let i = Math.round(rand(2, 5)); i > 0; i--) {
        bits.push({
          card,
          x,
          y: -1,
          vx: rand(-48, 48) * force + (storm ? 22 : 0),
          vy: -rand(45, 120) * force,
          r: rand(0.6, 1.6),
          bounced: false,
        });
      }
    };

    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      const boxes = new Map<Element, DOMRect>();
      for (const card of cards) {
        // the far side of the flip card is still laid out, but nobody sees it
        if (!card.hasAttribute("data-visible") || card.closest(".kj-flip-face[aria-hidden='true']")) continue;
        const box = card.getBoundingClientRect();
        if (box.top < 0 || box.top > window.innerHeight || box.width < 60) continue;
        boxes.set(card, box);
        const hits = box.width * hitsPerPx * dt;
        for (let n = Math.floor(hits) + (Math.random() < hits % 1 ? 1 : 0); n > 0; n--) hit(card, box.width);
      }

      puddles = puddles.filter((p) => (p.age += dt) < PUDDLE_LIFE && boxes.has(p.card));
      for (const p of puddles) {
        const box = boxes.get(p.card)!;
        const k = p.age / PUDDLE_LIFE;
        ctx.fillStyle = `rgba(${color},${0.6 * (1 - k)})`;
        ctx.beginPath();
        ctx.ellipse(box.left + p.x, box.top, p.r * (0.6 + k), 1.3 * (1 - k * 0.6), 0, 0, Math.PI * 2);
        ctx.fill();
      }

      bits = bits.filter((b) => {
        const box = boxes.get(b.card);
        if (!box) return false;
        b.vy += GRAVITY * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y > 0 && b.vy > 0) {
          // one small second bounce, then it is gone
          if (b.bounced || b.r < 0.9 || b.x < 0 || b.x > box.width) return false;
          b.bounced = true;
          b.y = 0;
          b.vy *= -0.4;
          b.vx *= 0.6;
          b.r *= 0.75;
        }
        ctx.fillStyle = `rgba(${color},${b.bounced ? 0.55 : 0.85})`;
        ctx.beginPath();
        ctx.arc(box.left + b.x, box.top + b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        return true;
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [storm, light]);

  // above the page's sections (1), below the menu (50)
  return (
    <canvas
      ref={canvas}
      aria-hidden
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 2 }}
    />
  );
}
