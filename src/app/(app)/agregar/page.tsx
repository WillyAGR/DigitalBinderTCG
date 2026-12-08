import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import AddCards from "./AddCards";

export const metadata = { title: "Agregar cartas" };

export default async function AddPage() {
  const user = await requireUser();
  const [decks, lists] = await Promise.all([
    prisma.deck.findMany({ where: { userId: user.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.cardList.findMany({ where: { userId: user.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <>
      <h1 className="text-2xl font-bold mb-1">Agregar cartas</h1>
      <p className="text-sm text-slate-600 mb-6">
        Busca la carta en el catálogo (TCGdex en español o pokemontcg.io en inglés). El nombre, el set, el tipo y la imagen se traen de ahí.
      </p>
      <AddCards decks={decks} lists={lists} />
    </>
  );
}
