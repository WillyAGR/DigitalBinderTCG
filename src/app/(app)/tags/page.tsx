import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { TAG_COLOR_NAMES, tagClass } from "@/lib/tags";
import StateForm from "@/components/StateForm";
import { inputCls } from "@/components/ui";
import { createTagAction, deleteTagAction, updateTagAction } from "../actions";

export const metadata = { title: "Mis tags" };

const ColorSelect = ({ value }: { value?: string }) => (
  <select name="color" defaultValue={value} className={inputCls} aria-label="Color">
    {TAG_COLOR_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
  </select>
);

export default async function TagsPage() {
  const user = await requireUser();
  const tags = await prisma.tag.findMany({
    where: { userId: user.id },
    orderBy: { name: "asc" },
    select: { id: true, name: true, color: true, _count: { select: { items: true } } },
  });

  return (
    <>
      <h1 className="text-2xl font-bold mb-1">Mis tags</h1>
      <p className="text-sm text-slate-600 mb-5">Etiquetas para tus cartas. Se ponen desde la ficha de cada carta, y en la colección puedes filtrar por ellas.</p>

      <StateForm action={createTagAction} submit="Crear tag" pending="Creando…" className="flex flex-wrap gap-3 mb-6">
        <input name="name" required maxLength={40} placeholder="Nombre, p. ej. Para cambiar" className={`${inputCls} flex-1 min-w-52`} />
        <ColorSelect />
      </StateForm>

      {tags.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-slate-600">Todavía no tienes tags.</div>
      ) : (
        <ul className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
          {tags.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Link href={`/coleccion?tag=${t.id}&estado=`} className={`rounded-full border px-3 py-1 text-sm font-medium ${tagClass(t.color)}`}>{t.name}</Link>
              <span className="text-sm text-slate-500 w-20">{t._count.items} {t._count.items === 1 ? "carta" : "cartas"}</span>
              <StateForm action={updateTagAction} submit="Guardar" className="flex flex-wrap items-center gap-2 flex-1"
                buttonClass="rounded-md border border-slate-300 bg-white text-sm font-semibold px-3 py-2 hover:bg-slate-50 disabled:opacity-50">
                <input type="hidden" name="id" value={t.id} />
                <input name="name" required maxLength={40} defaultValue={t.name} className={`${inputCls} w-44`} aria-label="Nombre" />
                <ColorSelect value={t.color} />
              </StateForm>
              <form action={deleteTagAction}>
                <input type="hidden" name="id" value={t.id} />
                <button className="text-sm text-rose-700 hover:underline">Borrar</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
