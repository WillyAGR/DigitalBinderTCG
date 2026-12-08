import type { CardKind } from "@/generated/prisma/enums";
import { KIND_BADGE, KIND_LABEL } from "@/lib/card-kinds";
import { tagClass } from "@/lib/tags";

export const inputCls = "rounded-md border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand";
export const labelCls = "flex flex-col gap-1 text-sm font-medium text-slate-700";

export function KindBadge({ kind }: { kind: CardKind }) {
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${KIND_BADGE[kind]}`}>{KIND_LABEL[kind]}</span>;
}

export function LangBadge({ language }: { language: string }) {
  return <span className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{language}</span>;
}

export function TagChip({ name, color }: { name: string; color: string }) {
  return <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${tagClass(color)}`}>{name}</span>;
}

/** Arte de la carta (viene de TCGdex o pokemontcg.io), o un recuadro si no hay imagen. */
export function CardArt({ src, alt, className = "" }: { src: string | null; alt: string; className?: string }) {
  if (!src) {
    return <div className={`aspect-[733/1024] rounded-md bg-slate-200 flex items-center justify-center text-xs text-slate-500 ${className}`}>Sin imagen</div>;
  }
  // eslint-disable-next-line @next/next/no-img-element -- arte de catálogos externos
  return <img src={src} alt={alt} loading="lazy" className={`aspect-[733/1024] w-full object-contain rounded-md ${className}`} />;
}

/** Botones − n + que mandan delta=-1 / delta=1 a una Server Action. `hidden` son los demás campos del formulario. */
export function Stepper({ action, hidden, value, label, max }: {
  action: (fd: FormData) => Promise<void>;
  hidden: Record<string, string>;
  value: number;
  label: string;
  max?: number;
}) {
  const btn = "w-9 h-9 sm:w-7 sm:h-7 text-lg sm:text-base flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent";
  return (
    <form action={action} className="inline-flex items-center rounded-md border border-slate-300 bg-white">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button name="delta" value="-1" disabled={value <= 0} className={`${btn} rounded-l-md`} aria-label={`Quitar una (${label})`}>−</button>
      <span className="min-w-8 sm:min-w-7 px-1 text-center text-sm font-semibold tabular-nums">{value}</span>
      <button name="delta" value="1" disabled={max !== undefined && value >= max} className={`${btn} rounded-r-md`} aria-label={`Sumar una (${label})`}>+</button>
    </form>
  );
}

/** Resumen de copias: tienes · en decks · en la pila · faltan. */
export function PileLine({ owned, inDecks, pile, missing }: { owned: number; inDecks: number; pile: number; missing: number }) {
  return (
    <p className="text-xs text-slate-600 flex flex-wrap gap-x-2">
      <span>Tienes <strong className="text-slate-900">{owned}</strong></span>
      {inDecks > 0 && <span>· En decks <strong className="text-slate-900">{inDecks}</strong></span>}
      <span>· Pila <strong className={pile > 0 ? "text-emerald-700" : "text-slate-900"}>{pile}</strong></span>
      {missing > 0 && <span className="text-rose-700 font-semibold">· Faltan {missing}</span>}
    </p>
  );
}
