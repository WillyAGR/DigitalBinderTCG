import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { pileOf } from "@/lib/binder";
import { TAG_COLOR_NAMES, tagClass } from "@/lib/tags";
import StateForm from "@/components/StateForm";
import { ago, eur, usd, variantLabel } from "@/lib/format";
import { CardArt, KindBadge, LangBadge, PileLine, inputCls, labelCls } from "@/components/ui";
import { ConfirmButton, Stepper } from "@/components/FormButtons";
import {
  addCardToDeckAction, addCardToListAction, adjustDeckCardAction, createTagAction,
  removeFromCollectionAction, setOwnedAction, toggleTagAction,
} from "../../actions";

export default async function CardPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const card = await prisma.card.findUnique({ where: { id } });
  if (!card) notFound();

  const [item, deckCards, listItems, tags, decks, lists] = await Promise.all([
    prisma.collectionItem.findUnique({
      where: { userId_cardId: { userId: user.id, cardId: id } },
      select: { quantity: true, notes: true, tags: { select: { tagId: true } } },
    }),
    prisma.deckCard.findMany({ where: { cardId: id, deck: { userId: user.id } }, select: { quantity: true, deck: { select: { id: true, name: true } } }, orderBy: { deck: { name: "asc" } } }),
    prisma.listItem.findMany({ where: { cardId: id, list: { userId: user.id } }, select: { quantity: true, list: { select: { id: true, name: true } } }, orderBy: { list: { name: "asc" } } }),
    prisma.tag.findMany({ where: { userId: user.id }, orderBy: { name: "asc" }, select: { id: true, name: true, color: true } }),
    prisma.deck.findMany({ where: { userId: user.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.cardList.findMany({ where: { userId: user.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const owned = item?.quantity ?? 0;
  const inDecks = deckCards.reduce((s, d) => s + d.quantity, 0);
  const pile = pileOf(owned, inDecks);
  const tagged = new Set(item?.tags.map((t) => t.tagId));
  const box = "rounded-lg border border-slate-200 bg-surface p-5";

  return (
    <>
      <nav className="text-xs text-slate-500 mb-3">
        <Link href="/coleccion" className="hover:underline">Mi colección</Link> <span className="mx-1">›</span> {card.name}
      </nav>
      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-56 sm:w-64 md:w-80 mx-auto md:mx-0 shrink-0"><CardArt src={card.imageUrl ?? card.thumbUrl} alt={card.name} className="shadow-lg" /></div>

        <div className="flex-1 flex flex-col gap-4 min-w-0">
          <section className={box}>
            <h1 className="text-2xl font-bold">{card.name}</h1>
            <p className="text-sm text-slate-600">{card.setName} · #{card.number} · {card.rarity}</p>
            <div className="flex flex-wrap gap-2 mt-2"><KindBadge kind={card.kind} /><LangBadge language={card.language} /></div>
            <div className="mt-4 rounded-md bg-slate-50 px-3 py-2 text-sm">
              {card.priceUsd != null ? (
                <p><strong className="text-xl">{usd(card.priceUsd)}</strong> <span className="text-slate-500">por copia · TCGplayer ({variantLabel(card.priceVariant)})</span>
                  {owned > 1 && <span className="text-slate-700"> · tus {owned} valen <strong>{usd(owned * card.priceUsd)}</strong></span>}</p>
              ) : <p className="text-slate-500">Sin precio en TCGplayer.</p>}
              {card.priceEur != null && <p className="text-slate-500">Cardmarket: {eur(card.priceEur)}</p>}
              <p className="text-xs text-slate-400">Precio actualizado {ago(card.priceUpdatedAt)}. Se refresca solo una vez al día, o con “Actualizar precios” en tu colección.</p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <PileLine {...pile} />
            </div>
            <StateForm action={setOwnedAction} submit="Guardar" className="mt-4 flex flex-col gap-3">
              <input type="hidden" name="cardId" value={card.id} />
              <label className={labelCls}>
                Copias que tienes
                <input name="quantity" type="number" min={0} max={999} defaultValue={owned} className={`${inputCls} w-28`} />
              </label>
              <label className={labelCls}>
                Notas
                <textarea name="notes" rows={2} maxLength={1000} defaultValue={item?.notes ?? ""} placeholder="Condición, dónde la guardas, para quién es…" className={inputCls} />
              </label>
            </StateForm>
          </section>

          <section className={box}>
            <h2 className="font-semibold mb-3">Tags</h2>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                {tags.map((t) => {
                  const on = tagged.has(t.id);
                  return (
                    <form key={t.id} action={toggleTagAction}>
                      <input type="hidden" name="cardId" value={card.id} />
                      <input type="hidden" name="tagId" value={t.id} />
                      <button aria-pressed={on} className={`rounded-full border px-3 py-1.5 sm:py-1 text-sm transition active:scale-95 ${on ? `${tagClass(t.color)} font-semibold` : "border-dashed border-slate-300 text-slate-500 hover:border-slate-500"}`}>
                        {on ? "✓ " : "+ "}{t.name}
                      </button>
                    </form>
                  );
                })}
              </div>
            )}
            <StateForm action={createTagAction} submit="Crear y poner" className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="cardId" value={card.id} />
              <label className={labelCls}>
                Tag nuevo
                <input name="name" required maxLength={40} placeholder="p. ej. Para cambiar" className={inputCls} />
              </label>
              <label className={labelCls}>
                Color
                <select name="color" className={inputCls}>{TAG_COLOR_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
              </label>
            </StateForm>
          </section>

          <section className={box}>
            <h2 className="font-semibold mb-3">En tus decks</h2>
            {deckCards.length === 0 ? (
              <p className="text-sm text-slate-500 mb-3">No está en ningún deck.</p>
            ) : (
              <ul className="flex flex-col gap-2 mb-4">
                {deckCards.map((d) => (
                  <li key={d.deck.id} className="flex items-center justify-between gap-3 text-sm">
                    <Link href={`/decks/${d.deck.id}`} className="text-brand-ink hover:underline truncate">{d.deck.name}</Link>
                    <Stepper action={adjustDeckCardAction} hidden={{ deckId: d.deck.id, cardId: card.id }} value={d.quantity} label={d.deck.name} max={60} />
                  </li>
                ))}
              </ul>
            )}
            {decks.length === 0 ? (
              <p className="text-sm text-slate-500"><Link href="/decks" className="text-brand-ink hover:underline">Crea un deck</Link> para poder meterle cartas.</p>
            ) : (
              <StateForm action={addCardToDeckAction} submit="Agregar al deck" className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="cardId" value={card.id} />
                <label className={labelCls}>
                  Deck
                  <select name="deckId" className={inputCls}>{decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
                </label>
                <label className={labelCls}>
                  Copias
                  <input name="qty" type="number" min={1} max={60} defaultValue={1} className={`${inputCls} w-20`} />
                </label>
              </StateForm>
            )}
          </section>

          <section className={box}>
            <h2 className="font-semibold mb-3">En tus listas</h2>
            {listItems.length === 0 ? (
              <p className="text-sm text-slate-500 mb-3">No está en ninguna lista.</p>
            ) : (
              <ul className="flex flex-wrap gap-2 mb-4">
                {listItems.map((l) => (
                  <li key={l.list.id}><Link href={`/listas/${l.list.id}`} className="rounded-full bg-slate-100 px-3 py-1 text-sm hover:bg-slate-200">{l.list.name} ×{l.quantity}</Link></li>
                ))}
              </ul>
            )}
            {lists.length === 0 ? (
              <p className="text-sm text-slate-500"><Link href="/listas" className="text-brand-ink hover:underline">Crea una lista</Link> para poder agregarle cartas.</p>
            ) : (
              <StateForm action={addCardToListAction} submit="Agregar a la lista" className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="cardId" value={card.id} />
                <label className={labelCls}>
                  Lista
                  <select name="listId" className={inputCls}>{lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
                </label>
              </StateForm>
            )}
          </section>

          {item && (
            <form action={removeFromCollectionAction}>
              <input type="hidden" name="cardId" value={card.id} />
              <ConfirmButton confirm="¿Quitar esta carta de tu colección? Se borran también sus tags y notas.">Quitar de mi colección</ConfirmButton>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
