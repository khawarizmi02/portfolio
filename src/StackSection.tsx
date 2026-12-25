// "One engineer, the whole build": the skills, next to a building site where each floor is a layer of the stack
// and the crane is how it all gets built. Hovering (or tapping) a skill or a part of the site lights the other.
import { Suspense, lazy, useState } from "react";
import type { LayerKey } from "./three/layers";
import "./stack.css";

const StackScene = lazy(() => import("./three/StackScene"));

type Skill = { icon: string; name: string; desc: string; layer: LayerKey };

const UP_FRONT: Skill[] = [
  { icon: "ph-atom", name: "React", desc: "interfaces that respond like apps, not pages", layer: "ui" },
  { icon: "ph-brackets-angle", name: "TypeScript", desc: "typed all the way to the edge", layer: "ui" },
  { icon: "ph-cursor-click", name: "UI/UX & CSS", desc: "motion, layout, and the details people feel", layer: "ui" },
];
const UNDER_THE_HOOD: Skill[] = [
  { icon: "ph-lightning", name: "Go", desc: "small, fast services that stay up", layer: "api" },
  { icon: "ph-database", name: "PostgreSQL", desc: "schemas built for the queries you'll actually run", layer: "data" },
  {
    icon: "ph-shipping-container",
    name: "Docker & Kubernetes",
    desc: 'packaged and deployed, not "works on my machine"',
    layer: "infra",
  },
];
const HOW_I_BUILD: Skill[] = [
  { icon: "ph-robot", name: "Claude Code", desc: "AI agents write code with me; I direct and review", layer: "build" },
  { icon: "ph-compass-tool", name: "Planning first", desc: "scope and design agreed before any code", layer: "build" },
  { icon: "ph-check-circle", name: "Code review", desc: "every change checked before it ships", layer: "build" },
  { icon: "ph-git-pull-request", name: "Git & pull requests", desc: "small changes, each one explained", layer: "build" },
  { icon: "ph-rocket-launch", name: "Deployment", desc: "set up, live, and handed over properly", layer: "build" },
];

export function StackSection({ reveal }: { reveal: (el: HTMLElement | null) => void }) {
  const [active, setActive] = useState<LayerKey | null>(null);

  const list = (title: string, skills: Skill[], wide = false) => (
    <div>
      <h6 className="kj-skills-title">{title}</h6>
      <ul className={wide ? "kj-skills kj-skills-wide" : "kj-skills"}>
        {skills.map((s) => (
          <li
            key={s.name}
            className="kj-skill"
            data-dim={active && active !== s.layer ? "" : undefined}
            onPointerEnter={(e) => e.pointerType === "mouse" && setActive(s.layer)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
          >
            <i className={`ph ${s.icon}`} aria-hidden />
            <div>
              <span className="kj-skill-name">{s.name}</span>
              <span className="kj-skill-desc">{s.desc}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <section id="stack" style={{ padding: "88px 0" }}>
      <div style={{ maxWidth: 1120, margin: "0 auto", padding: "0 32px" }}>
        <div
          ref={reveal}
          style={{ marginBottom: 48, display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}
        >
          <span style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--color-accent)" }}>
            02 / Stack
          </span>
          <h2 style={{ fontSize: "clamp(30px, 3.6vw, 44px)", margin: 0, letterSpacing: "-0.015em" }}>
            One engineer, the whole build
          </h2>
          <p style={{ color: "var(--color-neutral-500)", margin: 0, fontSize: 15, maxWidth: "56ch" }}>
            I plan it, direct AI agents to move faster, and review what ships, from schema to screen.
          </p>
        </div>
        <div ref={reveal} className="kj-stack-grid">
          <div className="kj-stack-scene">
            <Suspense fallback={null}>
              <StackScene active={active} onPick={setActive} />
            </Suspense>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 36 }}>
            {list("Up front", UP_FRONT)}
            {list("Under the hood", UNDER_THE_HOOD)}
          </div>
        </div>
        {/* runs under both columns, because it applies to everything above it */}
        <div ref={reveal} style={{ marginTop: 48 }}>
          {list("How I build", HOW_I_BUILD, true)}
        </div>
      </div>
    </section>
  );
}
