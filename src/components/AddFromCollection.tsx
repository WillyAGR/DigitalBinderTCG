import Link from "next/link";
import { prisma } from "@/lib/db";
import { CardArt, KindBadge, btnPrimary, btnSecondary, btnSm, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/FormButtons";

/**
 * Buscador para meter cartas de tu colección en un deck o una lista. La búsqueda va en la URL (?buscar=…)
 * y cada resultado tiene un botón que manda delta=1 a la acción.
 */
export default async function AddFromCollection({ userId, basePath, query, action, hidden, already }: {
  userId: string;
  basePath: string;
  query: string;
  action: (fd: FormData) => Promise<void>;
  hidden: Record<string, string>;
  already: Map<string, number>;
}) {
  const results = query
    ? await prisma.collectionItem.findMany({
        where: { userId, card: { OR: [{ name: { contains: query, mode: "insensitive" } }, { setName: { contains: query, mode: "insensitive" } }] } },
        orderBy: { card: { name: "asc" } },
        take: 24,
        select: { quantity: true, card: { select: { id: true, name: true, setName: true, number: true, kind: true, thumbUrl: true } } },
      })
    : [];

  return (
    <section className="rounded-lg border border-slate-200 bg-surface p-4">
      <h2 className="font-semibold mb-2">Agregar cartas de tu colección</h2>
      <form action={basePath} className="flex gap-2 mb-3">
        <input name="buscar" type="search" defaultValue={query} placeholder="Nombre o set…" className={`${inputCls} flex-1 min-w-0 h-9 sm:h-8 py-1`} />
        <button className={`${btnSecondary} ${btnSm}`}>Buscar</button>
      </form>
      <p className="text-xs text-slate-500 mb-3">
        ¿No la tienes todavía? Búscala en <Link href="/agregar" className="text-brand-ink hover:underline">Agregar cartas</Link> y mándala aquí con 0 copias.
      </p>
      {query && results.length === 0 && <p className="text-sm text-slate-500">No hay cartas en tu colección con “{query}”.</p>}
      <ul className="flex flex-col gap-2 max-h-[28rem] overflow-y-auto">
        {results.map(({ card, quantity }) => (
          <li key={card.id} className="flex items-center gap-3">
            <div className="w-10 shrink-0"><CardArt src={card.thumbUrl} alt="" /></div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{card.name}</p>
              <p className="text-xs text-slate-500 truncate">{card.setName} #{card.number} · tienes {quantity}{already.get(card.id) ? ` · ya hay ${already.get(card.id)}` : ""}</p>
              <KindBadge kind={card.kind} />
            </div>
            <form action={action}>
              {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
              <input type="hidden" name="cardId" value={card.id} />
              <SubmitButton name="delta" value="1" className={`${btnPrimary} ${btnSm}`}>+1</SubmitButton>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
