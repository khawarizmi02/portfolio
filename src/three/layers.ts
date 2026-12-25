// The parts of the Stack section's building site: four floors, bottom to top, and the crane that builds them.
// Shared by the 3D scene and the skill lists, so hovering either one lights the other.
export const FLOORS = ["infra", "data", "api", "ui"] as const;
export type FloorKey = (typeof FLOORS)[number];
export type LayerKey = FloorKey | "build";

export const LAYER_LABEL: Record<LayerKey, string> = {
  infra: "Infra",
  data: "Data",
  api: "API",
  ui: "Interface",
  build: "How I build",
};
