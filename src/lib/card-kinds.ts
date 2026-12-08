import type { CardKind } from "@/generated/prisma/enums";

// Nombres y colores de cada tipo de carta, y los filtros de tipo (?tipo=…) que usa la app.

export const KIND_LABEL: Record<CardKind, string> = {
  POKEMON: "Pokémon",
  ITEM: "Objeto",
  SUPPORTER: "Partidario",
  STADIUM: "Estadio",
  TOOL: "Equipable",
  TRAINER_OTHER: "Entrenador",
  BASIC_ENERGY: "Energía básica",
  SPECIAL_ENERGY: "Energía especial",
};

export const KIND_BADGE: Record<CardKind, string> = {
  POKEMON: "bg-rose-100 text-rose-800",
  ITEM: "bg-sky-100 text-sky-800",
  SUPPORTER: "bg-amber-100 text-amber-800",
  STADIUM: "bg-emerald-100 text-emerald-800",
  TOOL: "bg-violet-100 text-violet-800",
  TRAINER_OTHER: "bg-slate-200 text-slate-800",
  BASIC_ENERGY: "bg-yellow-100 text-yellow-800",
  SPECIAL_ENERGY: "bg-orange-100 text-orange-800",
};

/** Orden en que se agrupan las cartas de un deck (como se suele escribir una lista de deck). */
export const KIND_ORDER: CardKind[] = ["POKEMON", "SUPPORTER", "ITEM", "TOOL", "STADIUM", "TRAINER_OTHER", "SPECIAL_ENERGY", "BASIC_ENERGY"];

export const TRAINER_KINDS: CardKind[] = ["ITEM", "SUPPORTER", "STADIUM", "TOOL", "TRAINER_OTHER"];

/** Filtros de tipo, en el orden en que se muestran. */
export const TYPE_FILTERS = [
  { value: "pokemon", label: "Pokémon", kinds: ["POKEMON"] },
  { value: "entrenador", label: "Entrenadores", kinds: TRAINER_KINDS },
  { value: "objeto", label: "Objetos", kinds: ["ITEM"] },
  { value: "partidario", label: "Partidarios (Supporters)", kinds: ["SUPPORTER"] },
  { value: "estadio", label: "Estadios", kinds: ["STADIUM"] },
  { value: "equipable", label: "Equipables", kinds: ["TOOL"] },
  { value: "energia-especial", label: "Energías especiales", kinds: ["SPECIAL_ENERGY"] },
  { value: "energia-basica", label: "Energías básicas", kinds: ["BASIC_ENERGY"] },
] as const satisfies readonly { value: string; label: string; kinds: readonly CardKind[] }[];

export const kindsForFilter = (value: string): readonly CardKind[] | null =>
  TYPE_FILTERS.find((f) => f.value === value)?.kinds ?? null;
