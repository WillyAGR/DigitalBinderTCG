// Colores que se pueden elegir para un tag. Se guarda el nombre; las clases quedan escritas completas para Tailwind.
export const TAG_COLORS = {
  slate: "bg-slate-200 text-slate-800 border-slate-300",
  red: "bg-red-100 text-red-800 border-red-200",
  orange: "bg-orange-100 text-orange-800 border-orange-200",
  amber: "bg-amber-100 text-amber-800 border-amber-200",
  green: "bg-green-100 text-green-800 border-green-200",
  teal: "bg-teal-100 text-teal-800 border-teal-200",
  sky: "bg-sky-100 text-sky-800 border-sky-200",
  indigo: "bg-indigo-100 text-indigo-800 border-indigo-200",
  purple: "bg-purple-100 text-purple-800 border-purple-200",
  pink: "bg-pink-100 text-pink-800 border-pink-200",
} as const;

export type TagColor = keyof typeof TAG_COLORS;
export const TAG_COLOR_NAMES = Object.keys(TAG_COLORS) as TagColor[];

export const tagClass = (color: string) => TAG_COLORS[color as TagColor] ?? TAG_COLORS.slate;
