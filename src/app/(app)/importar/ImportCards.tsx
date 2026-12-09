"use client";
import { useActionState, useState } from "react";
import { importCardsAction, previewImportAction, type FormState, type ImportPreview } from "../actions";
import { CardArt, Segmented, Spinner, btnPrimary, inputCls, labelCls } from "@/components/ui";

type Option = { id: string; name: string };
type Dest = "coleccion" | "nuevo" | "deck";

const EXAMPLE = `Pokémon: 2
3 Mega Camerupt ex MEG 22
2 Magmortar JTG 21

Entrenador: 2
4 Ultra Ball MEG 131
2 Boss's Orders MEG 114

Energía: 1
8 Basic {R} Energy SVE 10`;

export default function ImportCards({ decks, initialDeck }: { decks: Option[]; initialDeck: string }) {
  const [preview, previewAction, reading] = useActionState<ImportPreview, FormData>(previewImportAction, {});
  const [result, importAction, importing] = useActionState<FormState, FormData>(importCardsAction, {});
  const [text, setText] = useState("");
  const [language, setLanguage] = useState<"ES" | "EN">("ES");
  const [dest, setDest] = useState<Dest>(initialDeck ? "deck" : "coleccion");
  const [deckId, setDeckId] = useState(initialDeck || decks[0]?.id || "");

  // La revisión vale para el texto y el idioma con que se hizo: si cambian, hay que revisar de nuevo.
  const current = preview.rows && preview.text === text.replace(/\r\n?/g, "\n").slice(0, 10_000) && preview.language === language;
  const found = current ? preview.rows!.filter((r) => r.card) : [];
  const missing = current ? preview.rows!.filter((r) => !r.card) : [];
  const copies = found.reduce((s, r) => s + r.qty, 0);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Pegar la lista */}
      <form action={previewAction} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-surface p-4">
        <h2 className="font-semibold">1. Pega la lista</h2>
        <p className="text-sm text-slate-600 -mt-2">
          En Pokémon TCG Live: abre el deck, toca <strong>Exportar</strong> y pégalo aquí. Cada línea es cantidad, nombre, set y número
          (por ejemplo <code className="rounded bg-slate-100 px-1">4 Ultra Ball MEG 131</code>). Los títulos como “Pokémon: 7” se ignoran.
        </p>
        <textarea
          name="text" value={text} onChange={(e) => setText(e.target.value)} rows={12} required maxLength={10_000}
          placeholder={EXAMPLE} spellCheck={false}
          className={`${inputCls} font-mono text-sm leading-relaxed`}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Segmented name="language" label="Idioma de las cartas" value={language} onChange={setLanguage} options={[["ES", "En español"], ["EN", "En inglés"]]} />
          <button disabled={reading || !text.trim()} className={btnPrimary}>
            {reading && <Spinner />}{reading ? "Buscando las cartas…" : "Revisar lista"}
          </button>
        </div>
        <p className="text-xs text-slate-500 -mt-1">
          La lista viene en inglés, pero se guardan las cartas en el idioma que elijas. Si alguna no existe en español, se usa la de inglés.
        </p>
        {preview.error && <p role="alert" className="text-sm text-rose-700">{preview.error}</p>}
      </form>

      {/* 2. Revisar */}
      {current && (
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-surface p-4">
          <h2 className="font-semibold">
            2. Revisa · {found.length} {found.length === 1 ? "carta" : "cartas"}, {copies} {copies === 1 ? "copia" : "copias"}
          </h2>
          {(missing.length > 0 || (preview.errors?.length ?? 0) > 0) && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              <p className="font-semibold mb-1">Estas líneas no se van a importar:</p>
              <ul className="list-disc pl-5 space-y-0.5">
                {missing.map((r) => <li key={r.line}><code>{r.raw}</code>: {r.note}</li>)}
                {preview.errors?.map((e) => <li key={e.line}><code>{e.raw}</code>: {e.reason}</li>)}
              </ul>
            </div>
          )}
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-8 gap-3">
            {found.map((r) => (
              <div key={r.line} className="relative">
                <CardArt src={r.card!.thumbUrl} alt={r.card!.name} />
                <span className="absolute -top-1.5 -right-1.5 min-w-7 h-7 px-1.5 rounded-full bg-brand text-on-brand text-sm font-bold flex items-center justify-center border-2 border-surface shadow">
                  {r.qty}
                </span>
                <p className="mt-1 text-xs font-semibold truncate" title={r.card!.name}>{r.card!.name}</p>
                <p className="text-[11px] text-slate-500 truncate">{r.card!.language} · #{r.card!.number} · {r.card!.setName}</p>
                {r.note && <p className="text-[11px] text-amber-700 leading-tight">{r.note}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. Importar */}
      {current && found.length > 0 && (
        <form action={importAction} className="flex flex-col gap-4 rounded-xl border-2 border-brand/50 bg-surface p-4">
          <h2 className="font-semibold">3. ¿A dónde van?</h2>
          {found.map((r) => <input key={r.line} type="hidden" name="item" value={`${r.card!.language}|${r.card!.externalId}|${r.qty}`} />)}
          <input type="hidden" name="dest" value={dest} />
          <Segmented
            name="_dest" label="Destino" value={dest} onChange={setDest}
            options={[["coleccion", "Mi colección"], ["nuevo", "Deck nuevo"], ...(decks.length ? [["deck", "Deck que ya tengo"] as const] : [])]}
          />
          {dest === "nuevo" && (
            <label className={`${labelCls} max-w-sm`}>
              Nombre del deck
              <input name="deckName" required maxLength={80} placeholder="p. ej. Camerupt Fuego" className={inputCls} />
            </label>
          )}
          {dest === "deck" && (
            <label className={`${labelCls} max-w-sm`}>
              Deck
              <select name="deckId" value={deckId} onChange={(e) => setDeckId(e.target.value)} className={inputCls}>
                {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <span className="text-xs font-normal text-slate-500">Las copias se suman a las que el deck ya tiene.</span>
            </label>
          )}
          {dest !== "coleccion" && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="alsoCollection" value="1" className="mt-0.5 size-4 accent-brand" />
              <span>
                Sumar también estas copias a mi colección
                <span className="block text-xs text-slate-500">Márcalo si ya tienes las cartas físicas. Si no, el deck te muestra cuáles te faltan.</span>
              </span>
            </label>
          )}
          {dest === "coleccion" && <p className="text-xs text-slate-500 -mt-2">Las copias se suman a las que ya tienes de cada carta.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button disabled={importing} className={`${btnPrimary} px-6`}>
              {importing && <Spinner />}{importing ? "Importando…" : `Importar ${copies} ${copies === 1 ? "copia" : "copias"}`}
            </button>
            {!importing && result.ok && <p className="text-sm text-emerald-700">{result.ok}</p>}
            {!importing && result.error && <p role="alert" className="text-sm text-rose-700">{result.error}</p>}
          </div>
        </form>
      )}

      {current && found.length === 0 && (
        <p className="text-sm text-slate-600">No se encontró ninguna carta de la lista. Revisa que cada línea tenga el set y el número.</p>
      )}
      {preview.rows && !current && !reading && (
        <p className="text-sm text-amber-700">Cambiaste la lista o el idioma: dale otra vez a “Revisar lista”.</p>
      )}
    </div>
  );
}
