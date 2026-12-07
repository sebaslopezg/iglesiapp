export interface ProjectorFontOption {
  id: string;
  label: string;
  cssFamily: string;
}

export interface ProjectorBackgroundPreset {
  id: string;
  label: string;
  backgroundColor: string;
  textColor: string;
}

export const PROJECTOR_FONT_OPTIONS: ProjectorFontOption[] = [
  {
    id: "system",
    label: "Sistema (Sans-serif)",
    cssFamily: "Inter, 'Segoe UI', system-ui, -apple-system, sans-serif",
  },
  {
    id: "segoe",
    label: "Segoe UI",
    cssFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
  },
  {
    id: "arial",
    label: "Arial",
    cssFamily: "Arial, Helvetica, sans-serif",
  },
  {
    id: "verdana",
    label: "Verdana",
    cssFamily: "Verdana, Geneva, Tahoma, sans-serif",
  },
  {
    id: "trebuchet",
    label: "Trebuchet MS",
    cssFamily: "'Trebuchet MS', 'Lucida Sans Unicode', sans-serif",
  },
  {
    id: "calibri",
    label: "Calibri",
    cssFamily: "Calibri, 'Gill Sans', sans-serif",
  },
];

export const PROJECTOR_BACKGROUND_PRESETS: ProjectorBackgroundPreset[] = [
  {
    id: "black",
    label: "Negro clásico",
    backgroundColor: "#000000",
    textColor: "#ffffff",
  },
  {
    id: "navy",
    label: "Azul noche",
    backgroundColor: "#09152b",
    textColor: "#f8fafc",
  },
  {
    id: "slate",
    label: "Gris oscuro",
    backgroundColor: "#111827",
    textColor: "#f9fafb",
  },
  {
    id: "white",
    label: "Blanco",
    backgroundColor: "#ffffff",
    textColor: "#0f172a",
  },
];
