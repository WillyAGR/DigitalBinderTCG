import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import StateForm from "@/components/StateForm";
import { inputCls, labelCls } from "@/components/ui";
import { logout } from "../../(auth)/actions";
import { changePasswordAction } from "../actions";

export const metadata = { title: "Mi cuenta" };

export default async function AccountPage() {
  const user = await requireUser();
  const [cards, copies, decks, lists, tags] = await Promise.all([
    prisma.collectionItem.count({ where: { userId: user.id, quantity: { gt: 0 } } }),
    prisma.collectionItem.aggregate({ where: { userId: user.id }, _sum: { quantity: true } }),
    prisma.deck.count({ where: { userId: user.id } }),
    prisma.cardList.count({ where: { userId: user.id } }),
    prisma.tag.count({ where: { userId: user.id } }),
  ]);
  const stats = [["Cartas distintas", cards], ["Copias", copies._sum.quantity ?? 0], ["Decks", decks], ["Listas", lists], ["Tags", tags]] as const;

  return (
    <div className="max-w-2xl flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Mi cuenta</h1>
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <p className="text-lg font-semibold">{user.name}</p>
        <p className="text-sm text-slate-600">Usuario: <strong>{user.username}</strong></p>
      </section>
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {stats.map(([label, n]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-4 text-center">
            <p className="text-2xl font-bold">{n}</p>
            <p className="text-xs text-slate-500">{label}</p>
          </div>
        ))}
      </section>
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="font-semibold mb-3">Cambiar contraseña</h2>
        <StateForm action={changePasswordAction} submit="Cambiar contraseña" className="flex flex-col gap-3 max-w-sm">
          <input type="text" name="username" autoComplete="username" defaultValue={user.username} hidden readOnly />
          <label className={labelCls}>Contraseña actual<input name="current" type="password" required autoComplete="current-password" className={inputCls} /></label>
          <label className={labelCls}>
            Nueva contraseña
            <input name="password" type="password" required minLength={10} maxLength={200} autoComplete="new-password" className={inputCls} />
            <span className="text-xs font-normal text-slate-500">Mínimo 10 caracteres.</span>
          </label>
          <label className={labelCls}>Repite la nueva<input name="confirm" type="password" required minLength={10} maxLength={200} autoComplete="new-password" className={inputCls} /></label>
        </StateForm>
      </section>
      <form action={logout}>
        <button className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50">Cerrar sesión</button>
      </form>
    </div>
  );
}
