// The staff in ACTiV's door demo. Shared by the 3D scene and the switches under it.
export const PEOPLE = ["Aina", "Farid", "Mei"] as const;
export type Person = (typeof PEOPLE)[number];
export type Access = Record<Person, boolean>;
