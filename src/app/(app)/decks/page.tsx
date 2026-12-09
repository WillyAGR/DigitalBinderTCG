import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ownedCounts } from "@/lib/binder";
import StateForm from "@/components/StateForm";
import { btnSecondary, inputCls } from "@/components/ui";
import { createDeckAction } from "../actions";
import { sumUsd, usd } from "@/lib/format";

export const metadata = { title: "Mis decks" };

export default async function DecksPage() {
  const user = await requireUser();
  const decks = await prisma.deck.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true, notes: true, cards: { select: { cardId: true, quantity: true, card: { select: { thumbUrl: true, kind: true, priceUsd: true } } } } },
  });
  const owned = await ownedCounts(user.id);

  return (
    <>
      <h1 className="text-2xl font-bold mb-1">Mis decks</h1>
      <p className="text-sm text-slate-600 mb-5">Las copias que pones en un deck salen de tu pila. Así sabes cuántas te quedan libres y cuántas te faltan.</p>

      <div className="flex flex-wrap items-start gap-3 mb-6">
        <StateForm action={createDeckAction} submit="Crear deck" pending="Creando…" className="flex flex-wrap gap-3 flex-1">
          <input name="name" required maxLength={80} placeholder="Nombre del deck, p. ej. Charizard ex" className={`${inputCls} flex-1 min-w-60`} />
        </StateForm>
        <Link href="/importar" className={btnSecondary}>Importar de TCG Live</Link>
      </div>

      {decks.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-surface p-10 text-center text-slate-600">Todavía no tienes decks.</div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {decks.map((d) => {
            const total = d.cards.reduce((s, c) => s + c.quantity, 0);
            const missing = d.cards.reduce((s, c) => s + Math.max(c.quantity - (owned.get(c.cardId) ?? 0), 0), 0);
            const cover = d.cards.find((c) => c.card.kind === "POKEMON")?.card.thumbUrl;
            const value = sumUsd(d.cards.map((c) => ({ qty: c.quantity, priceUsd: c.card.priceUsd }))).total;
            const toBuy = sumUsd(d.cards.map((c) => ({ qty: Math.max(c.quantity - (owned.get(c.cardId) ?? 0), 0), priceUsd: c.card.priceUsd }))).total;
            return (
              <Link key={d.id} href={`/decks/${d.id}`} className="flex gap-4 rounded-lg border border-slate-200 bg-surface p-4 hover:shadow-md hover:border-brand/40 transition">
                <div className="w-16 shrink-0 aspect-[733/1024] rounded bg-gradient-to-br from-ink to-brand overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element -- arte de catálogos externos */}
                  {cover && <img src={cover} alt="" className="w-full h-full object-cover" />}
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold truncate">{d.name}</h2>
                  <p className={`text-sm ${total === 60 ? "text-emerald-700" : "text-slate-600"}`}>{total} / 60 cartas</p>
                  {total > 0 && <p className="text-sm font-semibold">Vale {usd(value)}</p>}
                  {missing > 0 ? <p className="text-sm text-rose-700 font-semibold">Te faltan {missing} · {usd(toBuy)}</p> : total > 0 && <p className="text-sm text-emerald-700">Lo tienes todo</p>}
                  {d.notes && <p className="text-xs text-slate-500 line-clamp-2 mt-1">{d.notes}</p>}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
