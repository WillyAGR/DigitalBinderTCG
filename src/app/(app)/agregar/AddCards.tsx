"use client";
import { useActionState, useState } from "react";
import { addFromCatalogAction, searchCatalogAction, type AddState, type SearchResult, type SearchState } from "../actions";
import { CardArt, KindBadge, inputCls, labelCls } from "@/components/ui";
import { eur, usd, variantLabel } from "@/lib/format";

const priceOf = (c: SearchResult) => (c.price.usd != null ? usd(c.price.usd) : c.price.eur != null ? eur(c.price.eur) : null);

type Option = { id: string; name: string };

const HINTS = {
  ES: 'En español: "charizard ex", "poción", "pikachu 57" o el código de TCGdex "sv03-125"',
  EN: 'En inglés: "charizard ex", "potion", "pikachu 57" o el código de pokemontcg.io "sv3-125"',
} as const;

export default function AddCards({ decks, lists }: { decks: Option[]; lists: Option[] }) {
  const [search, searchAction, searching] = useActionState<SearchState, FormData>(searchCatalogAction, {});
  const [language, setLanguage] = useState<"ES" | "EN">("ES");
  // La carta abierta pertenece a una búsqueda: con una búsqueda nueva se cierra sola (con "Cargar más" se queda).
  const searchKey = `${search.language}:${search.query}`;
  const [picked, setPicked] = useState<{ key: string; card: SearchResult } | null>(null);
  const selected = picked?.key === searchKey ? picked.card : null;
  const shown = search.results?.length ?? 0;
  const total = search.total ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <form action={searchAction} className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <div className="flex rounded-md border border-slate-300 overflow-hidden text-sm" role="radiogroup" aria-label="Idioma de la carta">
            {(["ES", "EN"] as const).map((l) => (
              <label key={l} className={`px-3 py-2 cursor-pointer ${language === l ? "bg-ink text-white font-semibold" : "bg-white hover:bg-slate-50"}`}>
                <input type="radio" name="language" value={l} checked={language === l} onChange={() => setLanguage(l)} className="sr-only" />
                {l === "ES" ? "Español" : "Inglés"}
              </label>
            ))}
          </div>
          <input name="q" required minLength={2} defaultValue={search.query} placeholder="Buscar carta…" className={`${inputCls} flex-1 min-w-56`} autoFocus />
          <button disabled={searching} className="rounded-md bg-brand text-white font-semibold px-5 text-sm hover:bg-brand-dark disabled:opacity-50">
            {searching ? "Buscando…" : "Buscar"}
          </button>
        </div>
        <p className="text-xs text-slate-500">{HINTS[language]}</p>
      </form>

      {search.error && <p role="alert" className="text-rose-700 text-sm">{search.error}</p>}
      {search.results?.length === 0 && (
        <p className="text-slate-600 text-sm">
          No se encontró nada con “{search.query}” en {search.language === "ES" ? "español" : "inglés"}.
          {search.language === "ES" && " Algunas cartas viejas no están en el catálogo en español: prueba en inglés."}
        </p>
      )}

      {selected && (
        <AddPanel key={`${selected.language}-${selected.externalId}`} card={selected} decks={decks} lists={lists} onClose={() => setPicked(null)} />
      )}

      {shown > 0 && (
        <p className="text-sm text-slate-600 -mb-3">
          {total} {total === 1 ? "carta encontrada" : "cartas encontradas"}{total > shown && ` · mostrando ${shown}`}
        </p>
      )}

      {search.results && search.results.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
          {search.results.map((c) => (
            <button
              key={`${c.language}-${c.externalId}`}
              type="button"
              onClick={() => { setPicked({ key: searchKey, card: c }); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              className={`text-left rounded-lg border-2 bg-white p-2 transition hover:border-brand ${selected?.externalId === c.externalId ? "border-brand" : "border-slate-200"}`}
            >
              <CardArt src={c.thumbUrl} alt={c.name} />
              <p className="mt-2 text-sm font-semibold truncate">{c.name}</p>
              <p className="text-xs text-slate-500 truncate">{c.setName} #{c.number}</p>
              <div className="mt-1 flex items-center gap-2">
                <KindBadge kind={c.kind} />
                {c.owned > 0 && <span className="text-xs font-semibold text-emerald-700">Tienes {c.owned}</span>}
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-900">{priceOf(c) ?? <span className="text-xs font-normal text-slate-400">Sin precio</span>}</p>
            </button>
          ))}
        </div>
      )}

      {total > shown && (
        <form action={searchAction} className="flex justify-center">
          <input type="hidden" name="more" value="1" />
          <button disabled={searching} className="rounded-md border border-slate-300 bg-white px-6 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50">
            {searching ? "Cargando…" : `Cargar más (${total - shown} más)`}
          </button>
        </form>
      )}
    </div>
  );
}

function AddPanel({ card, decks, lists, onClose }: { card: SearchResult; decks: Option[]; lists: Option[]; onClose: () => void }) {
  const [state, action, saving] = useActionState<AddState, FormData>(addFromCatalogAction, {});
  const [deckId, setDeckId] = useState("");

  return (
    <div className="rounded-lg border-2 border-brand/60 bg-white p-4 flex flex-col sm:flex-row gap-5">
      <div className="w-48 self-center sm:self-start shrink-0"><CardArt src={card.imageUrl} alt={card.name} /></div>
      <form action={action} className="flex-1 flex flex-col gap-4">
        <input type="hidden" name="language" value={card.language} />
        <input type="hidden" name="externalId" value={card.externalId} />
        <div className="flex justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">{card.name}</h2>
            <p className="text-sm text-slate-600">{card.setName} · #{card.number} · {card.rarity}</p>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
              <KindBadge kind={card.kind} />
              {card.language === "ES" ? "Español · TCGdex" : "Inglés · pokemontcg.io"}: {card.externalId}
            </div>
            <p className="mt-2 text-sm">
              {card.price.usd != null ? (
                <><strong className="text-lg">{usd(card.price.usd)}</strong> <span className="text-slate-500">TCGplayer, {variantLabel(card.price.variant)}</span></>
              ) : card.price.eur != null ? (
                <><strong className="text-lg">{eur(card.price.eur)}</strong> <span className="text-slate-500">Cardmarket</span></>
              ) : <span className="text-slate-500">Sin precio de referencia</span>}
              {card.price.usd != null && card.price.eur != null && <span className="text-slate-500"> · Cardmarket {eur(card.price.eur)}</span>}
            </p>
            {card.owned > 0 && <p className="mt-1 text-sm text-emerald-700">Ya tienes {card.owned}.</p>}
          </div>
          <button type="button" onClick={onClose} className="self-start text-slate-400 hover:text-slate-900" aria-label="Cerrar">✕</button>
        </div>

        <div className="flex flex-wrap gap-4 items-end">
          <label className={labelCls}>
            Copias para tu colección
            <input name="qty" type="number" min={0} max={999} step={1} defaultValue={1} required className={`${inputCls} w-28`} />
          </label>
          <label className={labelCls}>
            Ponerla en un deck
            <select name="deckId" value={deckId} onChange={(e) => setDeckId(e.target.value)} className={inputCls}>
              <option value="">— Ninguno —</option>
              {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          {deckId && (
            <label className={labelCls}>
              Copias en el deck
              <input name="deckQty" type="number" min={1} max={60} step={1} defaultValue={1} required className={`${inputCls} w-24`} />
            </label>
          )}
          <label className={labelCls}>
            Agregarla a una lista
            <select name="listId" defaultValue="" className={inputCls}>
              <option value="">— Ninguna —</option>
              {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
        </div>
        <p className="text-xs text-slate-500 -mt-2">
          Pon 0 copias si solo quieres meterla en un deck o una lista (por ejemplo, una carta que todavía no tienes).
        </p>

        <div className="flex flex-wrap items-center gap-4">
          <button disabled={saving} className="rounded-md bg-brand text-white font-semibold px-5 py-2 hover:bg-brand-dark disabled:opacity-50">
            {saving ? "Guardando…" : "Guardar"}
          </button>
          {state.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
          {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
        </div>
      </form>
    </div>
  );
}
