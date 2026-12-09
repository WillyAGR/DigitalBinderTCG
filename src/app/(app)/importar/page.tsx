import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import ImportCards from "./ImportCards";

export const metadata = { title: "Importar lista" };

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ deck?: string | string[] }> }) {
  const user = await requireUser();
  const decks = await prisma.deck.findMany({ where: { userId: user.id }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const wanted = [(await searchParams).deck].flat()[0] ?? "";
  const initialDeck = decks.some((d) => d.id === wanted) ? wanted : "";
  return (
    <>
      <h1 className="text-2xl font-bold mb-1">Importar lista</h1>
      <p className="text-sm text-slate-600 mb-6">
        Pega una lista exportada de Pokémon TCG Live y mete todas las cartas de una vez a tu colección o a un deck.
      </p>
      <ImportCards decks={decks} initialDeck={initialDeck} />
    </>
  );
}
