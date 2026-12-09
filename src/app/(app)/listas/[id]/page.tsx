import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedCounts } from "@/lib/binder";
import StateForm from "@/components/StateForm";
import AddFromCollection from "@/components/AddFromCollection";
import { CardArt, KindBadge, LangBadge, btnPrimary, inputCls, labelCls } from "@/components/ui";
import { ConfirmButton, Stepper } from "@/components/FormButtons";
import { adjustListItemAction, deleteListAction, updateListAction } from "../../actions";
import { priceText, sumUsd, usd } from "@/lib/format";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function ListPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const user = await requireUser();
  const { id } = await params;
  const query = one((await searchParams).buscar).trim().slice(0, 80);

  const list = await prisma.cardList.findFirst({
    where: { id, userId: user.id },
    select: {
      id: true, name: true, description: true,
      items: { orderBy: { addedAt: "desc" }, select: { quantity: true, card: { select: { id: true, name: true, setName: true, number: true, kind: true, language: true, thumbUrl: true, priceUsd: true, priceEur: true } } } },
    },
  });
  if (!list) notFound();
  const owned = await ownedCounts(user.id, list.items.map((i) => i.card.id));
  const value = sumUsd(list.items.map((i) => ({ qty: i.quantity, priceUsd: i.card.priceUsd })));
  const notOwned = sumUsd(list.items.map((i) => ({ qty: Math.max(i.quantity - (owned.get(i.card.id) ?? 0), 0), priceUsd: i.card.priceUsd })));

  return (
    <>
      <nav className="text-xs text-slate-500 mb-3">
        <Link href="/listas" className="hover:underline">Mis listas</Link> <span className="mx-1">›</span> {list.name}
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-bold">{list.name}</h1>
        {list.items.length > 0 && (
          <Link href={`/listas/${list.id}/compartir`} className={btnPrimary}>Imagen “Ando buscando”</Link>
        )}
      </div>
      {list.description && <p className="text-sm text-slate-600">{list.description}</p>}
      <p className="text-sm text-slate-500 mb-5">
        {list.items.length} {list.items.length === 1 ? "carta" : "cartas"} · vale <strong className="text-slate-900">{usd(value.total)}</strong>
        {notOwned.total > 0 && <> · lo que no tienes cuesta <strong className="text-rose-700">{usd(notOwned.total)}</strong></>}
        {value.sinPrecio > 0 && ` · ${value.sinPrecio} sin precio`}
      </p>

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0">
          {list.items.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-surface p-10 text-center text-slate-600">
              La lista está vacía. Agrega cartas de tu colección, o desde <Link href="/agregar" className="text-brand-ink hover:underline">Agregar cartas</Link>.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
              {list.items.map(({ card, quantity }) => {
                const have = owned.get(card.id) ?? 0;
                return (
                  <article key={card.id} className="flex flex-col rounded-lg border border-slate-200 bg-surface p-2">
                    <Link href={`/carta/${card.id}`}><CardArt src={card.thumbUrl} alt={card.name} /></Link>
                    <p className="mt-2 text-sm font-semibold truncate">{card.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{card.setName} · #{card.number}</p>
                    <div className="flex gap-1 my-1"><KindBadge kind={card.kind} /><LangBadge language={card.language} /></div>
                    <p className="text-sm font-semibold">{priceText(card)}</p>
                    <p className={`text-xs ${have > 0 ? "text-emerald-700" : "text-slate-500"}`}>{have > 0 ? `Tienes ${have}` : "No la tienes"}</p>
                    <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">En la lista</span>
                      <Stepper action={adjustListItemAction} hidden={{ listId: list.id, cardId: card.id }} value={quantity} label={card.name} />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <aside className="lg:w-96 shrink-0 flex flex-col gap-5">
          <AddFromCollection
            userId={user.id} basePath={`/listas/${list.id}`} query={query}
            action={adjustListItemAction} hidden={{ listId: list.id }}
            already={new Map(list.items.map((i) => [i.card.id, i.quantity]))}
          />
          <section className="rounded-lg border border-slate-200 bg-surface p-4">
            <h2 className="font-semibold mb-3">Datos de la lista</h2>
            <StateForm action={updateListAction} submit="Guardar" className="flex flex-col gap-3">
              <input type="hidden" name="id" value={list.id} />
              <label className={labelCls}>Nombre<input name="name" required maxLength={80} defaultValue={list.name} className={inputCls} /></label>
              <label className={labelCls}>Descripción<textarea name="description" rows={2} maxLength={500} defaultValue={list.description ?? ""} className={inputCls} /></label>
            </StateForm>
            <form action={deleteListAction} className="mt-4 pt-4 border-t border-slate-100">
              <input type="hidden" name="id" value={list.id} />
              <ConfirmButton confirm="¿Borrar esta lista? Las cartas de tu colección no cambian.">Borrar esta lista</ConfirmButton>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
