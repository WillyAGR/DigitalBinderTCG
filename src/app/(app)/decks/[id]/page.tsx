import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { deckUsage, ownedCounts } from "@/lib/binder";
import { KIND_LABEL, KIND_ORDER } from "@/lib/card-kinds";
import StateForm from "@/components/StateForm";
import AddFromCollection from "@/components/AddFromCollection";
import { CardArt, btnPrimary, btnSecondary, inputCls, labelCls } from "@/components/ui";
import { ConfirmButton, Stepper } from "@/components/FormButtons";
import { adjustDeckCardAction, deleteDeckAction, refreshPricesAction, updateDeckAction } from "../../actions";
import { priceText, sumUsd, usd } from "@/lib/format";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function DeckPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const user = await requireUser();
  const { id } = await params;
  const query = one((await searchParams).buscar).trim().slice(0, 80);

  const deck = await prisma.deck.findFirst({
    where: { id, userId: user.id },
    select: {
      id: true, name: true, notes: true,
      cards: { select: { quantity: true, card: { select: { id: true, name: true, setName: true, number: true, kind: true, thumbUrl: true, priceUsd: true, priceEur: true } } } },
    },
  });
  if (!deck) notFound();

  const cardIds = deck.cards.map((c) => c.card.id);
  const [owned, otherDecks] = await Promise.all([ownedCounts(user.id, cardIds), deckUsage(user.id, cardIds, deck.id)]);

  // Por carta: tienes, la usan tus otros decks, y lo que falta para armar este deck.
  //  faltan      = copias que no tienes ni aunque desarmes los otros decks
  //  compartidas = las tienes, pero hoy están puestas en otros decks
  const rows = deck.cards.map(({ quantity, card }) => {
    const have = owned.get(card.id) ?? 0;
    const other = otherDecks.get(card.id) ?? 0;
    const missing = Math.max(quantity - have, 0);
    const shared = Math.max(Math.min(quantity, have) - Math.max(have - other, 0), 0);
    return { card, quantity, have, other, missing, shared };
  });
  const total = rows.reduce((s, r) => s + r.quantity, 0);
  const missing = rows.reduce((s, r) => s + r.missing, 0);
  const shared = rows.reduce((s, r) => s + r.shared, 0);
  const value = sumUsd(rows.map((r) => ({ qty: r.quantity, priceUsd: r.card.priceUsd })));
  const toBuy = sumUsd(rows.map((r) => ({ qty: r.missing, priceUsd: r.card.priceUsd })));
  const groups = KIND_ORDER.map((kind) => ({
    kind,
    rows: rows.filter((r) => r.card.kind === kind).sort((a, b) => b.quantity - a.quantity || a.card.name.localeCompare(b.card.name, "es")),
  })).filter((g) => g.rows.length > 0);

  return (
    <>
      <nav className="text-xs text-slate-500 mb-3">
        <Link href="/decks" className="hover:underline">Mis decks</Link> <span className="mx-1">›</span> {deck.name}
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl font-bold">{deck.name}</h1>
          <p className="text-sm">
            <span className={total === 60 ? "text-emerald-700 font-semibold" : total > 60 ? "text-rose-700 font-semibold" : "text-slate-600"}>{total} / 60 cartas</span>
            {missing > 0 ? <span className="text-rose-700 font-semibold"> · te faltan {missing}</span> : total > 0 && <span className="text-emerald-700"> · las tienes todas</span>}
            {shared > 0 && <span className="text-amber-700"> · {shared} compartidas con otros decks</span>}
          </p>
        </div>
        <div className="flex flex-col items-end gap-3 ml-auto">
        <div className="flex flex-wrap justify-end gap-2">
          <Link href={`/importar?deck=${deck.id}`} className={btnSecondary}>Importar lista</Link>
          {missing > 0 && (
            <Link href={`/decks/${deck.id}/compartir`} className={btnPrimary}>Imagen “Ando buscando”</Link>
          )}
        </div>
        <div className="flex flex-wrap items-end justify-end gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Valor del deck</p>
            <p className="text-2xl font-bold">{usd(value.total)}</p>
          </div>
          {toBuy.total > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Te cuesta completarlo</p>
              <p className="text-2xl font-bold text-rose-700">{usd(toBuy.total)}</p>
            </div>
          )}
          <StateForm action={refreshPricesAction} submit="Actualizar precios" pending="Actualizando…" className="flex flex-col items-start gap-1"
            variant="secondary">{null}</StateForm>
        </div>
        </div>
      </div>
      {(value.sinPrecio > 0 || toBuy.sinPrecio > 0) && (
        <p className="text-xs text-slate-500 -mt-3 mb-4">{value.sinPrecio} {value.sinPrecio === 1 ? "copia no tiene" : "copias no tienen"} precio y no {value.sinPrecio === 1 ? "suma" : "suman"} al total.</p>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0 flex flex-col gap-5">
          {groups.length === 0 && (
            <div className="rounded-lg border border-slate-200 bg-surface p-10 text-center text-slate-600">El deck está vacío. Busca cartas de tu colección a la derecha.</div>
          )}
          {groups.map((g) => (
            <section key={g.kind} className="rounded-lg border border-slate-200 bg-surface">
              <h2 className="px-4 py-2 border-b border-slate-200 font-semibold flex justify-between">
                {KIND_LABEL[g.kind]} <span className="text-slate-500 font-normal">{g.rows.reduce((s, r) => s + r.quantity, 0)}</span>
              </h2>
              <ul className="divide-y divide-slate-100">
                {g.rows.map((r) => (
                  <li key={r.card.id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1.5 px-3 sm:px-4 py-2.5 sm:py-2">
                    <div className="w-10 shrink-0"><CardArt src={r.card.thumbUrl} alt="" /></div>
                    <div className="flex-1 min-w-0 basis-[calc(100%-3.25rem)] sm:basis-auto">
                      <Link href={`/carta/${r.card.id}`} className="text-sm font-medium hover:underline sm:truncate block">{r.card.name}</Link>
                      <p className="text-xs text-slate-500 sm:truncate">
                        {r.card.setName} #{r.card.number} · tienes {r.have}{r.other > 0 && ` · otros decks usan ${r.other}`}
                      </p>
                    </div>
                    <div className="flex w-full sm:w-auto items-center justify-end gap-3 pl-[3.25rem] sm:pl-0">
                    <div className="mr-auto sm:mr-0 sm:text-right text-xs whitespace-nowrap sm:w-24">
                      <p className="font-semibold text-slate-900">{r.card.priceUsd != null ? usd(r.card.priceUsd * r.quantity) : priceText(r.card)}</p>
                      {r.quantity > 1 && r.card.priceUsd != null && <p className="text-slate-500">{usd(r.card.priceUsd)} c/u</p>}
                    </div>
                    {r.missing > 0 ? (
                      <span className="text-xs font-semibold text-rose-700 whitespace-nowrap">Faltan {r.missing}</span>
                    ) : r.shared > 0 ? (
                      <span className="text-xs font-semibold text-amber-700 whitespace-nowrap" title="Las tienes, pero están puestas en otros decks">Compartida</span>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-700" aria-label="Completa">✓</span>
                    )}
                    <Stepper action={adjustDeckCardAction} hidden={{ deckId: deck.id, cardId: r.card.id }} value={r.quantity} label={r.card.name} max={60} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <aside className="lg:w-96 shrink-0 flex flex-col gap-5">
          <AddFromCollection
            userId={user.id} basePath={`/decks/${deck.id}`} query={query}
            action={adjustDeckCardAction} hidden={{ deckId: deck.id }}
            already={new Map(rows.map((r) => [r.card.id, r.quantity]))}
          />

          <section className="rounded-lg border border-slate-200 bg-surface p-4">
            <h2 className="font-semibold mb-3">Datos del deck</h2>
            <StateForm action={updateDeckAction} submit="Guardar" className="flex flex-col gap-3">
              <input type="hidden" name="id" value={deck.id} />
              <label className={labelCls}>Nombre<input name="name" required maxLength={80} defaultValue={deck.name} className={inputCls} /></label>
              <label className={labelCls}>Notas<textarea name="notes" rows={3} maxLength={2000} defaultValue={deck.notes ?? ""} className={inputCls} /></label>
            </StateForm>
            <form action={deleteDeckAction} className="mt-4 pt-4 border-t border-slate-100">
              <input type="hidden" name="id" value={deck.id} />
              <ConfirmButton confirm="¿Borrar este deck? Las cartas vuelven a la pila.">Borrar este deck</ConfirmButton>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
