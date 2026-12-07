export type PrimaryColorId =
  | "emperor"
  | "denim"
  | "ming"
  | "earth"
  | "campfire"
  | "grapevine"
  | "tree-frog"
  | "warm"
  | "cool";

export interface PrimaryColorOption {
  id: PrimaryColorId;
  label: string;
  swatchHex: string;
  group: "primary" | "secondary";
}

export const DEFAULT_PRIMARY_COLOR: PrimaryColorId = "denim";

export const PRIMARY_COLOR_OPTIONS: PrimaryColorOption[] = [
  { id: "emperor", label: "Emperor", swatchHex: "#4b207f", group: "primary" },
  { id: "denim", label: "Denim", swatchHex: "#2f557f", group: "primary" },
  { id: "ming", label: "Ming", swatchHex: "#3e8391", group: "primary" },
  { id: "earth", label: "Earth", swatchHex: "#5e3929", group: "primary" },
  { id: "campfire", label: "Campfire", swatchHex: "#e36520", group: "primary" },
  { id: "grapevine", label: "Grapevine", swatchHex: "#7f264a", group: "primary" },
  { id: "tree-frog", label: "Tree Frog", swatchHex: "#448d21", group: "primary" },
  { id: "warm", label: "Warm", swatchHex: "#ffa92d", group: "secondary" },
  { id: "cool", label: "Cool", swatchHex: "#4d7549", group: "secondary" },
];

export function isValidPrimaryColor(value: string | null): value is PrimaryColorId {
  return PRIMARY_COLOR_OPTIONS.some((option) => option.id === value);
}
