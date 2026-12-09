import type { CardKind } from "@/generated/prisma/enums";
import { KIND_BADGE, KIND_LABEL } from "@/lib/card-kinds";
import { tagClass } from "@/lib/tags";

export const inputCls = "rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base sm:text-sm text-slate-900 shadow-xs focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/30";
export const labelCls = "flex flex-col gap-1 text-sm font-medium text-slate-700";

// ---------- Botones ----------
// Todos del mismo alto (más altos en el celular, para el dedo), con efecto al apretar y anillo al navegar con teclado.

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-lg font-semibold text-sm whitespace-nowrap select-none cursor-pointer " +
  "h-11 sm:h-9 px-4 transition duration-150 active:scale-[.97] " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 " +
  "disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100";

/** Acción principal de la pantalla: Guardar, Buscar, Crear… */
export const btnPrimary = `${btnBase} bg-brand text-on-brand shadow-sm hover:bg-brand-dark hover:shadow`;
/** Acción secundaria: Cargar más, Aplicar, Cerrar sesión… */
export const btnSecondary = `${btnBase} border border-slate-300 bg-surface text-slate-800 shadow-xs hover:bg-slate-50 hover:border-slate-400`;
/** Borrar o quitar algo. */
export const btnDanger = `${btnBase} border border-rose-200 bg-surface text-rose-700 hover:bg-rose-50 hover:border-rose-300`;
/** Versión chica de cualquiera de los anteriores (en tarjetas y filas). */
export const btnSm = "h-9 sm:h-8 px-3 text-xs";

/** Ruedita de "cargando" para poner dentro de un botón. */
export function Spinner({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`inline-block size-4 rounded-full border-2 border-current border-r-transparent animate-spin ${className}`} />;
}

/** Botones pegados para elegir una opción (p. ej. Español | Inglés). Funciona dentro de un formulario: manda `name`. */
export function Segmented<T extends string>({ name, label, value, options, onChange }: {
  name: string;
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-11 sm:h-9 rounded-lg border border-slate-300 bg-surface p-0.5 text-sm shadow-xs">
      {options.map(([v, text]) => (
        <label key={v} className={`flex items-center px-3 rounded-md cursor-pointer transition has-focus-visible:ring-2 has-focus-visible:ring-brand ${value === v ? "bg-brand text-on-brand font-semibold shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}>
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
          {text}
        </label>
      ))}
    </div>
  );
}

export function KindBadge({ kind }: { kind: CardKind }) {
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${KIND_BADGE[kind]}`}>{KIND_LABEL[kind]}</span>;
}

export function LangBadge({ language }: { language: string }) {
  return <span className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{language}</span>;
}

export function TagChip({ name, color }: { name: string; color: string }) {
  return <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${tagClass(color)}`}>{name}</span>;
}

/** Arte de la carta (viene de TCGdex), o un recuadro si no hay imagen. */
export function CardArt({ src, alt, className = "" }: { src: string | null; alt: string; className?: string }) {
  if (!src) {
    return <div className={`aspect-[733/1024] rounded-md bg-slate-200 flex items-center justify-center text-xs text-slate-500 ${className}`}>Sin imagen</div>;
  }
  // eslint-disable-next-line @next/next/no-img-element -- arte de catálogos externos
  return <img src={src} alt={alt} loading="lazy" className={`aspect-[733/1024] w-full object-contain rounded-md ${className}`} />;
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
