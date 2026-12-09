import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import StateForm from "@/components/StateForm";
import { inputCls } from "@/components/ui";
import { createListAction } from "../actions";
import { sumUsd, usd } from "@/lib/format";

export const metadata = { title: "Mis listas" };

export default async function ListsPage() {
  const user = await requireUser();
  const lists = await prisma.cardList.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true, description: true, items: { select: { quantity: true, card: { select: { thumbUrl: true, priceUsd: true } } }, orderBy: { addedAt: "desc" } }, _count: { select: { items: true } } },
  });

  return (
    <>
      <h1 className="text-2xl font-bold mb-1">Mis listas</h1>
      <p className="text-sm text-slate-600 mb-5">Para lo que quieras: cartas que buscas, para cambiar, favoritas… Pueden tener cartas que todavía no tienes.</p>

      <StateForm action={createListAction} submit="Crear lista" pending="Creando…" className="flex flex-wrap gap-3 mb-6">
        <input name="name" required maxLength={80} placeholder="Nombre, p. ej. Quiero conseguir" className={`${inputCls} flex-1 min-w-52`} />
        <input name="description" maxLength={500} placeholder="Descripción (opcional)" className={`${inputCls} flex-1 min-w-52`} />
      </StateForm>

      {lists.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-surface p-10 text-center text-slate-600">Todavía no tienes listas.</div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {lists.map((l) => (
            <Link key={l.id} href={`/listas/${l.id}`} className="rounded-lg border border-slate-200 bg-surface p-4 hover:shadow-md hover:border-brand/40 transition">
              <div className="flex -space-x-6 mb-3 h-20">
                {l.items.slice(0, 4).map((it, i) => (
                  // eslint-disable-next-line @next/next/no-img-element -- arte de catálogos externos
                  <img key={i} src={it.card.thumbUrl ?? ""} alt="" className="h-20 aspect-[733/1024] rounded border-2 border-surface shadow bg-slate-200 object-cover" />
                ))}
              </div>
              <h2 className="font-semibold truncate">{l.name}</h2>
              <p className="text-sm text-slate-600">{l._count.items} {l._count.items === 1 ? "carta" : "cartas"} · {usd(sumUsd(l.items.map((it) => ({ qty: it.quantity, priceUsd: it.card.priceUsd }))).total)}</p>
              {l.description && <p className="text-xs text-slate-500 line-clamp-2 mt-1">{l.description}</p>}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
