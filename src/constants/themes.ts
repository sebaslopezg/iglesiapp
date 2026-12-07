export type PrimaryColorId =
  | "indigo"
  | "sky"
  | "emerald"
  | "violet"
  | "rose"
  | "amber";

export interface PrimaryColorOption {
  id: PrimaryColorId;
  label: string;
  swatchHex: string;
}

export const PRIMARY_COLOR_OPTIONS: PrimaryColorOption[] = [
  { id: "indigo", label: "Índigo", swatchHex: "#4f46e5" },
  { id: "sky", label: "Celeste", swatchHex: "#0284c7" },
  { id: "emerald", label: "Esmeralda", swatchHex: "#059669" },
  { id: "violet", label: "Violeta", swatchHex: "#7c3aed" },
  { id: "rose", label: "Rosa", swatchHex: "#e11d48" },
  { id: "amber", label: "Ámbar", swatchHex: "#d97706" },
];
