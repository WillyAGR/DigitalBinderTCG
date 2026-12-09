import Link from "next/link";
import ShareImage from "@/components/ShareImage";
import { LangBadge } from "@/components/ui";
import { wantedFileName, type Wanted } from "@/lib/wanted";

/** Pantalla "Ando buscando" de una lista o un deck: la imagen, los botones para mandarla y lo que sale en ella. */
export default function WantedShare({ wanted }: { wanted: Wanted }) {
  const isDeck = wanted.kind === "deck";
  const base = isDeck ? `/decks/${wanted.id}` : `/listas/${wanted.id}`;
  return (
    <>
      <nav className="text-xs text-slate-500 mb-3">
        <Link href={isDeck ? "/decks" : "/listas"} className="hover:underline">{isDeck ? "Mis decks" : "Mis listas"}</Link> <span className="mx-1">›</span>{" "}
        <Link href={base} className="hover:underline">{wanted.name}</Link> <span className="mx-1">›</span> Imagen
      </nav>
      <h1 className="text-2xl font-bold">Ando buscando</h1>
      <p className="text-sm text-slate-600 mb-5 max-w-2xl">
        {isDeck
          ? <>Una imagen con las cartas que te faltan para armar “{wanted.name}”: las copias del deck que no tienes en tu colección, y su idioma.</>
          : <>Una imagen con lo que te falta de “{wanted.name}”: cada carta con las copias que te faltan y su idioma.</>}{" "}
        Las que ya tienes completas no salen. Los colores son los de tu tema.
      </p>

      {wanted.cards.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-surface p-10 text-center text-slate-600 max-w-xl">
          {wanted.total === 0
            ? (isDeck ? "El deck está vacío." : "La lista está vacía.")
            : (isDeck ? "Ya tienes en tu colección todas las cartas de este deck: no falta nada." : "Ya tienes todas las cartas de esta lista: no falta nada.")}{" "}
          <Link href={base} className="text-brand-ink hover:underline">Volver</Link>
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-8">
          <ShareImage src={`${base}/imagen`} fileName={wantedFileName(wanted.name)} title={`Ando buscando: ${wanted.name}`} />
          <section className="lg:w-80 shrink-0">
            <h2 className="font-semibold mb-2">
              Lo que sale en la imagen · {wanted.cards.reduce((n, c) => n + c.missing, 0)} copias
            </h2>
            <ul className="rounded-lg border border-slate-200 bg-surface divide-y divide-slate-100 text-sm">
              {wanted.cards.map((c) => (
                <li key={c.id} className="flex items-center gap-2 px-3 py-2">
                  <span className="font-bold tabular-nums w-8">×{c.missing}</span>
                  <span className="flex-1 min-w-0 truncate">{c.name} <span className="text-slate-500">#{c.number}</span></span>
                  <LangBadge language={c.language} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
