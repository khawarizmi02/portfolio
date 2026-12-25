// ACTiV's door demo: the 3D scene, and one switch per person for who may open the door. Clicking a person in the
// scene does the same as their switch; the switches also work by keyboard and screen reader.
import { Suspense, lazy, useState } from "react";
import { PEOPLE, type Access, type Person } from "./three/people";
import "./door.css";

const DoorScene = lazy(() => import("./three/DoorScene"));

export function DoorDemo() {
  const [access, setAccess] = useState<Access>({ Aina: true, Farid: false, Mei: true });
  const toggle = (who: Person) => setAccess((a) => ({ ...a, [who]: !a[who] }));

  return (
    <div className="kj-door">
      <div className="kj-door-scene">
        <Suspense fallback={null}>
          <DoorScene access={access} onToggle={toggle} />
        </Suspense>
      </div>
      <div className="kj-door-controls" role="group" aria-labelledby="door-hint">
        <span id="door-hint">Who can open the door?</span>
        {PEOPLE.map((who) => (
          <button key={who} type="button" role="switch" aria-checked={access[who]} onClick={() => toggle(who)}>
            <i className={`ph ${access[who] ? "ph-check-circle" : "ph-prohibit"}`} aria-hidden />
            {who}
          </button>
        ))}
      </div>
    </div>
  );
}
