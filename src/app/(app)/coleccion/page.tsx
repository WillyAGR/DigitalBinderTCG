import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { deckUsage, pileOf } from "@/lib/binder";
import { TYPE_FILTERS, kindsForFilter } from "@/lib/card-kinds";
import { adjustOwnedAction, refreshPricesAction } from "../actions";
import StateForm from "@/components/StateForm";
import { priceText, sumUsd, usd } from "@/lib/format";
import { CardArt, KindBadge, LangBadge, PileLine, Stepper, TagChip } from "@/components/ui";
import { tagClass } from "@/lib/tags";

export const metadata = { title: "Mi colección" };

const PAGE_SIZE = 48;
type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const ESTADOS = [
  { value: "", label: "Las que tengo" },
  { value: "pila", label: "En la pila" },
  { value: "decks", label: "En decks" },
  { value: "faltan", label: "Me faltan" },
] as const;

const ORDENES = [
  { value: "", label: "Nombre" },
  { value: "set", label: "Set y número" },
  { value: "cantidad", label: "Más copias" },
  { value: "precio", label: "Más caras" },
  { value: "valor", label: "Más valor (precio × copias)" },
  { value: "recientes", label: "Agregadas hace poco" },
] as const;

type Params = { q: string; tipo: string; tag: string; estado: string; idioma: string; orden: string };

function href(p: Params, page = 1) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v) sp.set(k, v);
  if (page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return qs ? `/coleccion?${qs}` : "/coleccion";
}

export default async function CollectionPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const p: Params = {
    q: one(sp.q).trim().slice(0, 100),
    tipo: kindsForFilter(one(sp.tipo)) ? one(sp.tipo) : "",
    tag: one(sp.tag),
    estado: ESTADOS.some((e) => e.value === one(sp.estado)) ? one(sp.estado) : "",
    idioma: ["ES", "EN"].includes(one(sp.idioma)) ? one(sp.idioma) : "",
    orden: one(sp.orden),
  };
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const cardSelect = { id: true, name: true, setName: true, number: true, kind: true, language: true, thumbUrl: true, imageUrl: true, priceUsd: true, priceEur: true } as const;
  const [items, usage, tags] = await Promise.all([
    prisma.collectionItem.findMany({
      where: { userId: user.id },
      select: { quantity: true, updatedAt: true, card: { select: cardSelect }, tags: { select: { tag: { select: { id: true, name: true, color: true } } } } },
    }),
    deckUsage(user.id),
    prisma.tag.findMany({ where: { userId: user.id }, orderBy: { name: "asc" }, select: { id: true, name: true, color: true } }),
  ]);

  // Cartas que tus decks usan pero que no están en tu colección (para "Me faltan").
  const inCollection = new Set(items.map((i) => i.card.id));
  const notOwnedIds = [...usage.keys()].filter((id) => !inCollection.has(id));
  const notOwned = notOwnedIds.length ? await prisma.card.findMany({ where: { id: { in: notOwnedIds } }, select: cardSelect }) : [];

  const all = [
    ...items.map((i) => ({ card: i.card, updatedAt: i.updatedAt, tags: i.tags.map((t) => t.tag), ...pileOf(i.quantity, usage.get(i.card.id) ?? 0) })),
    ...notOwned.map((card) => ({ card, updatedAt: new Date(0), tags: [] as { id: string; name: string; color: string }[], ...pileOf(0, usage.get(card.id) ?? 0) })),
  ];

  // Todos los filtros menos el de tipo; así cada botón de tipo muestra cuántas hay con lo demás aplicado.
  const q = p.q.toLowerCase();
  const base = all.filter((r) =>
    (p.estado === "pila" ? r.pile > 0 : p.estado === "decks" ? r.inDecks > 0 : p.estado === "faltan" ? r.missing > 0 : r.owned > 0) &&
    (!q || r.card.name.toLowerCase().includes(q) || r.card.setName.toLowerCase().includes(q)) &&
    (!p.tag || r.tags.some((t) => t.id === p.tag)) &&
    (!p.idioma || r.card.language === p.idioma),
  );
  const kinds = kindsForFilter(p.tipo);
  const rows = kinds ? base.filter((r) => kinds.includes(r.card.kind)) : base;

  const byName = (a: (typeof rows)[number], b: (typeof rows)[number]) => a.card.name.localeCompare(b.card.name, "es");
  rows.sort(
    p.orden === "set" ? (a, b) => a.card.setName.localeCompare(b.card.setName, "es") || a.card.number.localeCompare(b.card.number, "es", { numeric: true })
    : p.orden === "cantidad" ? (a, b) => b.owned - a.owned || byName(a, b)
    : p.orden === "precio" ? (a, b) => (b.card.priceUsd ?? -1) - (a.card.priceUsd ?? -1) || byName(a, b)
    : p.orden === "valor" ? (a, b) => (b.card.priceUsd ?? 0) * b.owned - (a.card.priceUsd ?? 0) * a.owned || byName(a, b)
    : p.orden === "recientes" ? (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()
    : byName,
  );

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const shown = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const owned = all.filter((r) => r.owned > 0);
  const totals = {
    distinct: owned.length,
    copies: owned.reduce((s, r) => s + r.owned, 0),
    pile: owned.reduce((s, r) => s + r.pile, 0),
    missing: all.reduce((s, r) => s + r.missing, 0),
  };
  // Valor de lo que tienes y de lo que te falta para tus decks (precio de referencia en USD).
  const value = sumUsd(owned.map((r) => ({ qty: r.owned, priceUsd: r.card.priceUsd })));
  const missingCost = sumUsd(all.map((r) => ({ qty: r.missing, priceUsd: r.card.priceUsd })));
  const filtered = rows.length !== owned.length || p.estado ? sumUsd(rows.map((r) => ({ qty: p.estado === "faltan" ? r.missing : r.owned, priceUsd: r.card.priceUsd }))) : null;
  const activeTag = tags.find((t) => t.id === p.tag);
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1 text-sm whitespace-nowrap ${on ? "bg-ink text-white border-ink" : "bg-white border-slate-300 text-slate-700 hover:border-slate-500"}`;

  const filters = (
    <form action="/coleccion" className="grid grid-cols-2 sm:flex sm:flex-wrap items-end gap-3 text-sm">
      {p.q && <input type="hidden" name="q" value={p.q} />}
      {p.tipo && <input type="hidden" name="tipo" value={p.tipo} />}
      <Select name="estado" label="Mostrar" value={p.estado} options={ESTADOS} />
      <Select name="idioma" label="Idioma" value={p.idioma} options={[{ value: "", label: "Todos" }, { value: "ES", label: "Español" }, { value: "EN", label: "Inglés" }]} />
      <Select name="tag" label="Tag" value={p.tag} options={[{ value: "", label: "Cualquiera" }, ...tags.map((t) => ({ value: t.id, label: t.name }))]} />
      <Select name="orden" label="Ordenar por" value={p.orden} options={ORDENES} />
      <button className="rounded-md bg-ink text-white sm:bg-white sm:text-slate-900 border border-slate-300 px-3 py-2 font-semibold sm:hover:bg-slate-50">Aplicar</button>
      {(p.q || p.tipo || p.tag || p.estado || p.idioma) && <Link href="/coleccion" className="py-2 text-center text-brand hover:underline">Quitar filtros</Link>}
    </form>
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl font-bold">{p.q ? `Resultados para “${p.q}”` : "Mi colección"}</h1>
          <p className="text-sm text-slate-600">
            {totals.distinct} cartas distintas · {totals.copies} copias · <span className="text-emerald-700">{totals.pile} en la pila</span>
            {totals.missing > 0 && <> · <Link href={href({ ...p, estado: "faltan" })} className="text-rose-700 hover:underline">te faltan {totals.missing} para tus decks</Link></>}
          </p>
        </div>
        <Link href="/agregar" className="rounded-md bg-brand text-white text-sm font-semibold px-4 py-2 hover:bg-brand-dark">+ Agregar cartas</Link>
      </div>

      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-slate-200 bg-white px-4 py-3 mb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Valor de tu colección</p>
          <p className="text-xl sm:text-2xl font-bold">{usd(value.total)}</p>
        </div>
        {missingCost.total > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Para completar tus decks</p>
            <p className="text-xl sm:text-2xl font-bold text-rose-700">{usd(missingCost.total)}</p>
          </div>
        )}
        {filtered && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{p.estado === "faltan" ? "Lo que falta (filtrado)" : "Con estos filtros"}</p>
            <p className="text-xl sm:text-2xl font-bold text-slate-700">{usd(filtered.total)}</p>
          </div>
        )}
        <div className="col-span-2 sm:flex-1 sm:min-w-60 text-xs text-slate-500">
          Precio de mercado de TCGplayer por copia (versión normal, o holo si no hay normal).
          {value.sinPrecio > 0 && ` ${value.sinPrecio} ${value.sinPrecio === 1 ? "copia no tiene" : "copias no tienen"} precio y no ${value.sinPrecio === 1 ? "suma" : "suman"}.`}
        </div>
        <StateForm action={refreshPricesAction} submit="Actualizar precios" pending="Actualizando…" className="col-span-2 sm:col-span-1 flex flex-col items-start gap-1"
          buttonClass="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50">{null}</StateForm>
      </div>

      {/* Tipo */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-3" role="group" aria-label="Filtrar por tipo">
        <Link href={href({ ...p, tipo: "" })} className={chip(!p.tipo)}>Todas <span className="opacity-60">{base.length}</span></Link>
        {TYPE_FILTERS.map((f) => {
          const n = base.filter((r) => (f.kinds as readonly string[]).includes(r.card.kind)).length;
          return (
            <Link key={f.value} href={href({ ...p, tipo: p.tipo === f.value ? "" : f.value })} className={chip(p.tipo === f.value)}>
              {f.label} <span className="opacity-60">{n}</span>
            </Link>
          );
        })}
      </div>

      {/* Estado, idioma, orden, tag: plegados en el celular, abiertos en pantallas grandes */}
      <details className="md:hidden mb-5 rounded-lg border border-slate-200 bg-white">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
          Filtros y orden{(p.tag || p.estado || p.idioma || p.orden) && <span className="ml-2 rounded-full bg-ink text-white px-2 py-0.5 text-xs">activos</span>}
        </summary>
        <div className="px-4 pb-4">{filters}</div>
      </details>
      <div className="hidden md:block mb-5">{filters}</div>
      {activeTag && (
        <p className="mb-4 text-sm text-slate-600">Con el tag <span className={`rounded-full border px-2 py-0.5 ${tagClass(activeTag.color)}`}>{activeTag.name}</span></p>
      )}

      {shown.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-slate-600">
          {all.length === 0 ? (
            <>Tu colección está vacía. <Link href="/agregar" className="text-brand hover:underline">Agrega tus primeras cartas</Link>.</>
          ) : "No hay cartas que coincidan con los filtros."}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
          {shown.map((r) => (
            <article key={r.card.id} className="flex flex-col rounded-lg border border-slate-200 bg-white p-2 hover:shadow-md transition">
              <Link href={`/carta/${r.card.id}`} className="block">
                <CardArt src={r.card.thumbUrl ?? r.card.imageUrl} alt={r.card.name} className={r.owned === 0 ? "opacity-50 grayscale" : ""} />
                <h2 className="mt-2 text-sm font-semibold leading-snug line-clamp-2">{r.card.name}</h2>
              </Link>
              <p className="text-[11px] text-slate-500 truncate">{r.card.setName} · #{r.card.number}</p>
              <div className="flex flex-wrap gap-1 my-1">
                <KindBadge kind={r.card.kind} />
                <LangBadge language={r.card.language} />
                {r.tags.map((t) => <TagChip key={t.id} name={t.name} color={t.color} />)}
              </div>
              <p className="text-sm font-semibold">
                {priceText(r.card)}
                {r.owned > 1 && r.card.priceUsd != null && <span className="text-xs font-normal text-slate-500"> · ×{r.owned} = {usd(r.owned * r.card.priceUsd)}</span>}
              </p>
              <div className="mt-auto pt-1 flex flex-col gap-1.5">
                <PileLine owned={r.owned} inDecks={r.inDecks} pile={r.pile} missing={r.missing} />
                <Stepper action={adjustOwnedAction} hidden={{ cardId: r.card.id }} value={r.owned} label={r.card.name} />
              </div>
            </article>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-4 mt-8 text-sm">
          {current > 1 ? <Link href={href(p, current - 1)} className="text-brand hover:underline">‹ Anterior</Link> : <span className="text-slate-300">‹ Anterior</span>}
          <span>Página {current} de {totalPages}</span>
          {current < totalPages ? <Link href={href(p, current + 1)} className="text-brand hover:underline">Siguiente ›</Link> : <span className="text-slate-300">Siguiente ›</span>}
        </nav>
      )}
    </>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value: string; options: readonly { value: string; label: string }[] }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
      {label}
      <select name={name} defaultValue={value} className="w-full sm:w-auto rounded-md border border-slate-300 bg-white px-2 py-2 text-base sm:text-sm font-normal text-slate-900">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
