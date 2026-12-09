// Temas de color de la app (los colores de la app están en src/app/globals.css, en [data-theme="…"]).
// Cada usuario elige el suyo en "Mi cuenta" y se guarda en User.theme. Estos valores son los mismos, para las
// muestras del selector y para la imagen de "ando buscando", que no pasa por el CSS.

export const THEMES = [
  { id: "binder", name: "Binder", ink: "#1a1433", ink2: "#2a2150", brand: "#6d28d9", onBrand: "#ffffff", accent: "#facc15" },
  { id: "fuego", name: "Fuego", ink: "#2a0e08", ink2: "#4a1a0e", brand: "#dc2626", onBrand: "#ffffff", accent: "#fb923c" },
  { id: "agua", name: "Agua", ink: "#0a1d3a", ink2: "#12305c", brand: "#2563eb", onBrand: "#ffffff", accent: "#38bdf8" },
  { id: "planta", name: "Planta", ink: "#0d2216", ink2: "#173a25", brand: "#16a34a", onBrand: "#ffffff", accent: "#a3e635" },
  { id: "electrico", name: "Eléctrico", ink: "#1c1917", ink2: "#2e2a24", brand: "#facc15", onBrand: "#1c1917", accent: "#facc15" },
  { id: "psiquico", name: "Psíquico", ink: "#2a0f2b", ink2: "#44184a", brand: "#db2777", onBrand: "#ffffff", accent: "#f0abfc" },
  { id: "hielo", name: "Hielo", ink: "#0c2a33", ink2: "#134250", brand: "#0891b2", onBrand: "#ffffff", accent: "#a5f3fc" },
  { id: "noche", name: "Noche", ink: "#0b0f14", ink2: "#1a2230", brand: "#334155", onBrand: "#ffffff", accent: "#22d3ee" },
] as const;

export type Theme = (typeof THEMES)[number];
export type ThemeId = Theme["id"];
export const DEFAULT_THEME: ThemeId = "binder";

/** Claro, oscuro o automático (como esté el celular o la compu). */
export const COLOR_MODES = [
  ["auto", "Automático"],
  ["light", "Claro"],
  ["dark", "Oscuro"],
] as const;
export type ColorMode = (typeof COLOR_MODES)[number][0];
export const isColorMode = (v: unknown): v is ColorMode => COLOR_MODES.some(([m]) => m === v);
export const colorModeOf = (v: unknown): ColorMode => (isColorMode(v) ? v : "auto");

export const isTheme = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v);
export const themeOf = (v: unknown): Theme => THEMES.find((t) => t.id === v) ?? THEMES[0];
