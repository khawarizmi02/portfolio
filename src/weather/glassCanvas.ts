// The canvas half of CardGlass: water running down a card, and dust that the cursor wipes away.
// Both keep text readable: `textTop` is where the card's text begins, and effects thin out below it.
// It is 0 on a card that is all text.

export type Pane = { ctx: CanvasRenderingContext2D; w: number; h: number; textTop: number };
export type Painter = {
  /** Advance by `dt` seconds and draw. Returns false when nothing is moving, so the loop can rest. */
  frame: (dt: number) => boolean;
  /** Draw one still picture, for visitors who prefer reduced motion. */
  still: () => void;
  /** The cursor passed over this point of the card. */
  wipe?: (x: number, y: number) => void;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/* ── Rain and storm ── */

type Drop = { x: number; y: number; r: number; grow: number; life: number; run: boolean; v: number; vt: number; next: number; trail: [number, number, number][] };

const RUN_AT = 5.2; // a bead this big is too heavy to hold on
const TRAIL_LIFE = 2.6; // seconds a wet trail takes to dry

let sprite: HTMLCanvasElement | undefined;
// One droplet, drawn like a tiny lens: dark at the top, bright at the bottom, with a highlight.
function dropSprite() {
  if (sprite) return sprite;
  sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const c = sprite.getContext("2d")!;
  c.beginPath();
  c.arc(32, 32, 29, 0, Math.PI * 2);
  const body = c.createLinearGradient(0, 3, 0, 61);
  body.addColorStop(0, "rgba(20,40,60,.5)");
  body.addColorStop(0.5, "rgba(140,170,195,.28)");
  body.addColorStop(1, "rgba(255,255,255,.75)");
  c.fillStyle = body;
  c.fill();
  c.strokeStyle = "rgba(20,40,60,.4)";
  c.lineWidth = 3;
  c.stroke();
  c.beginPath();
  c.ellipse(23, 19, 8, 5, -0.6, 0, Math.PI * 2);
  c.fillStyle = "rgba(255,255,255,.95)";
  c.fill();
  return sprite;
}

// Fine spray caught on the glass: tiny, uneven flecks, some of them two or three droplets run together.
type Fleck = { x: number; y: number; r: number; shape: number; age: number; life: number };
let flecks: HTMLCanvasElement[] | undefined;
function fleckSprites() {
  return (flecks ??= Array.from({ length: 8 }, (_, i) => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 32;
    const c = cv.getContext("2d")!;
    const blobs = Array.from({ length: 1 + (i % 4) }, (_, j) =>
      j === 0 ? [16, 16, rand(7, 10)] : [16 + rand(-8, 8), 16 + rand(-9, 9), rand(3, 6)],
    );
    const paint = (dy: number, grow: number, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      for (const [x, y, r] of blobs) {
        c.moveTo(x + r + grow, y + dy);
        c.arc(x, y + dy, r + grow, 0, Math.PI * 2);
      }
      c.fill();
    };
    paint(-1.5, 1, "rgba(18,34,52,.6)"); // shaded top
    paint(2, 0, "rgba(240,248,255,.85)"); // light gathered at the bottom
    paint(0, -1.5, "rgba(120,148,172,.55)");
    return cv;
  }));
}

export function rainPainter({ ctx, w, h, textTop }: Pane, storm: boolean): Painter {
  const small = window.innerWidth < 640;
  const beadZone = textTop || h * 0.4; // big beads form over the picture, or near the top of an all-text card
  const max = Math.min(110, Math.round(((w * beadZone) / 1500) * (storm ? 1.3 : 1) * (small ? 0.6 : 1)));
  const maxRunners = (storm ? 5 : 3) - (small ? 1 : 0);
  const lean = storm ? 0.22 : 0; // storm wind pushes the water sideways
  let drops: Drop[] = [];

  const bead = (x: number, y: number, r: number, grow: number, life: number): Drop => ({
    x, y, r, grow, life, run: false, v: 0, vt: 0, next: 0, trail: [],
  });
  const spawn = () => drops.push(bead(rand(0, w), rand(0, beadZone), rand(1.2, 3.6), Math.random() < 0.35 ? rand(0.2, 0.6) : 0, rand(12, 30)));
  for (let i = 0; i < max * 0.7; i++) spawn();
  // a few start nearly heavy enough, so water runs soon after the card appears
  for (let i = 0; i < maxRunners; i++) drops.push(bead(rand(w * 0.05, w * 0.95), rand(0, beadZone * 0.5), rand(4, 5.2), rand(0.3, 0.8), 30));

  const maxSpray = Math.min(320, Math.round(((w * h) / 620) * (storm ? 1.3 : 1) * (small ? 0.8 : 1)));
  const fleck = (age = 0): Fleck => ({
    x: rand(0, w),
    y: rand(0, h),
    r: Math.random() < 0.15 ? rand(2, 3.2) : rand(0.7, 1.8),
    shape: Math.floor(Math.random() * 8),
    age,
    life: rand(2.5, 9),
  });
  let spray = Array.from({ length: maxSpray }, () => fleck(rand(0.2, 2)));

  const step = (dt: number) => {
    // each fleck dries up and a new one lands somewhere else
    spray = spray.map((s) => ((s.age += dt) < s.life ? s : fleck()));
    if (drops.length < max && Math.random() < dt * (storm ? 14 : 8)) spawn();
    let runners = drops.filter((d) => d.run).length;
    const shed: Drop[] = [];
    for (const d of drops) {
      for (const p of d.trail) p[2] -= dt;
      while (d.trail.length && d.trail[0][2] <= 0) d.trail.shift();
      if (!d.run) {
        d.life -= dt;
        if (d.r < RUN_AT) d.r += d.grow * dt;
        else if (runners < maxRunners) {
          d.run = true;
          runners++;
        }
        continue;
      }
      // running water sticks and slips instead of falling evenly
      if ((d.next -= dt) <= 0) {
        d.vt = Math.random() < 0.3 ? rand(4, 14) : rand(50, 130) * (storm ? 1.6 : 1);
        d.next = rand(0.2, 0.9);
      }
      d.v += (d.vt - d.v) * Math.min(1, dt * 5);
      const dy = d.v * dt;
      d.y += dy;
      d.x += dy * lean + Math.sin(d.y / 17) * dy * 0.12;
      if (d.y - d.r < h) d.trail.push([d.x, d.y, TRAIL_LIFE]);
      if (d.y < textTop && Math.random() < dy / 14) {
        shed.push(bead(d.x + rand(-1, 1), d.y - d.r * 2, rand(0.7, 1.4), 0, rand(3, 7)));
        d.r = Math.max(3.4, d.r - 0.05);
      }
      // it wipes the spray off the glass as it goes, and swallows the beads in its way
      for (const s of spray) if (Math.abs(s.x - d.x) < d.r + 1 && Math.abs(s.y - d.y) < d.r + dy) s.age = s.life;
      for (const o of drops) {
        if (o === d || o.run || o.life <= 0 || o.y < d.y) continue;
        if (Math.hypot(o.x - d.x, o.y - d.y) < o.r + d.r + 0.5) {
          d.r = Math.min(7, Math.cbrt(d.r ** 3 + o.r ** 3));
          o.life = 0;
        }
      }
    }
    // a drop that left the card stays until its trail dries
    drops = drops.filter((d) => (d.run ? d.y - d.r < h || d.trail.length > 0 : d.life > 0)).concat(shed);
  };

  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    const shapes = fleckSprites();
    for (const s of spray) {
      // lands with a small splat, then holds, then dries
      const size = s.r * 3.2 * (1 + Math.max(0, 0.12 - s.age) * 6);
      ctx.globalAlpha = Math.min(1, s.age * 12, (s.life - s.age) * 1.5) * (s.y > textTop ? 0.62 : 0.95);
      ctx.drawImage(shapes[s.shape], s.x - size / 2, s.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    const img = dropSprite();
    ctx.lineCap = ctx.lineJoin = "round";
    for (const d of drops) {
      if (d.trail.length < 2) continue;
      // one stroke per trail, fading towards its dry end and thinner over text
      const [, top, age] = d.trail[0];
      const [, bottom, fresh] = d.trail[d.trail.length - 1];
      const wet = (y: number, t: number) => `rgba(200,222,240,${(t / TRAIL_LIFE) * (y > textTop ? 0.1 : 0.32)})`;
      const fade = ctx.createLinearGradient(0, top, 0, Math.max(bottom, top + 0.1));
      fade.addColorStop(0, wet(top, Math.min(age, TRAIL_LIFE * 0.1)));
      if (top < textTop && bottom > textTop) {
        const cut = (textTop - top) / (bottom - top);
        const t = age + (fresh - age) * cut;
        fade.addColorStop(cut, wet(textTop, t));
        fade.addColorStop(cut, wet(textTop + 1, t));
      }
      fade.addColorStop(1, wet(bottom, fresh));
      ctx.strokeStyle = fade;
      ctx.lineWidth = d.r * 1.3;
      ctx.beginPath();
      for (const [x, y] of d.trail) ctx.lineTo(x, y);
      ctx.stroke();
    }
    for (const d of drops) {
      const tall = d.run ? 1.25 + Math.min(0.5, d.v / 200) : 1.1;
      ctx.globalAlpha = (d.run ? 1 : Math.min(1, d.life)) * (d.y > textTop ? 0.5 : 0.95);
      ctx.drawImage(img, d.x - d.r, d.y - d.r * tall, d.r * 2, d.r * 2 * tall);
    }
    ctx.globalAlpha = 1;
  };

  return {
    frame: (dt) => {
      step(dt);
      draw();
      return true;
    },
    still: draw,
  };
}

/* ── Haze ── */

const WIPE_LIFE = 26; // seconds until wiped glass is fully dusty again; it stays clean for the first third
const WIPE_RADIUS = 46;

export function dustPainter({ ctx, w, h, textTop }: Pane, light: boolean): Painter {
  const scale = ctx.getTransform().a;
  const dust = document.createElement("canvas");
  dust.width = ctx.canvas.width;
  dust.height = ctx.canvas.height;
  const c = dust.getContext("2d")!;
  c.scale(scale, scale);
  const tone = light ? "176,138,88" : "190,156,110";
  const allText = textTop === 0;
  const film = c.createLinearGradient(0, 0, 0, h);
  const cut = Math.min(1, textTop / h);
  if (!allText) {
    film.addColorStop(0, `rgba(${tone},.42)`);
    film.addColorStop(Math.max(0, cut - 0.08), `rgba(${tone},.34)`);
  }
  film.addColorStop(cut, `rgba(${tone},${allText ? 0.2 : cut < 1 ? 0.05 : 0.4})`);
  film.addColorStop(1, `rgba(${tone},${allText ? 0.26 : cut < 1 ? 0.06 : 0.44})`);
  c.fillStyle = film;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 130; i++) {
    const y = rand(0, h);
    c.fillStyle = `rgba(${Math.random() < 0.5 ? "255,238,208" : "110,80,45"},${rand(0.1, 0.4) * (allText ? 0.7 : y > textTop ? 0.3 : 1)})`;
    c.beginPath();
    c.arc(rand(0, w), y, rand(0.3, 1.1), 0, Math.PI * 2);
    c.fill();
  }

  const brush = document.createElement("canvas");
  brush.width = brush.height = WIPE_RADIUS * 2;
  const b = brush.getContext("2d")!;
  const g = b.createRadialGradient(WIPE_RADIUS, WIPE_RADIUS, 0, WIPE_RADIUS, WIPE_RADIUS, WIPE_RADIUS);
  g.addColorStop(0, "#000");
  g.addColorStop(0.55, "rgba(0,0,0,.8)");
  g.addColorStop(1, "transparent");
  b.fillStyle = g;
  b.fillRect(0, 0, WIPE_RADIUS * 2, WIPE_RADIUS * 2);

  let wipes: { x: number; y: number; t: number }[] = [];
  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(dust, 0, 0, w, h);
    ctx.globalCompositeOperation = "destination-out";
    for (const p of wipes) {
      const a = Math.min(1, p.t / (WIPE_LIFE * 0.65));
      ctx.globalAlpha = a;
      ctx.drawImage(brush, p.x - WIPE_RADIUS, p.y - WIPE_RADIUS);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  };

  return {
    frame: (dt) => {
      for (const p of wipes) p.t -= dt;
      wipes = wipes.filter((p) => p.t > 0);
      draw();
      return wipes.length > 0;
    },
    still: draw,
    wipe: (x, y) => {
      // going over a clean spot again keeps it clean instead of stacking up more spots
      const near = wipes.filter((p) => Math.hypot(p.x - x, p.y - y) < 16);
      for (const p of near) p.t = WIPE_LIFE;
      if (!near.length) wipes.push({ x, y, t: WIPE_LIFE });
    },
  };
}
