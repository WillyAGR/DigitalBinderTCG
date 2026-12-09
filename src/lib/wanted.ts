import "server-only";
import { prisma } from "@/lib/db";
import { ownedCounts } from "@/lib/binder";
import { KIND_ORDER } from "@/lib/card-kinds";

export type WantedCard = {
  id: string;
  name: string;
  setName: string;
  number: string;
  language: string;
  thumbUrl: string | null;
  missing: number; // copias que pide la lista menos las que ya tienes
};

/** Lo que te falta de una lista o un deck, para la imagen "ando buscando". total = cartas distintas que tiene. */
export type Wanted = { kind: "lista" | "deck"; id: string; name: string; cards: WantedCard[]; total: number };

type Row = { quantity: number; card: Omit<WantedCard, "missing"> };
const cardSelect = { id: true, name: true, setName: true, number: true, language: true, thumbUrl: true } as const;

/** Por carta: copias pedidas menos las que tienes en tu colección; las completas no salen. */
async function missingOf(userId: string, rows: Row[]): Promise<WantedCard[]> {
  const owned = await ownedCounts(userId, rows.map((r) => r.card.id));
  return rows
    .map(({ card, quantity }) => ({ ...card, missing: Math.max(quantity - (owned.get(card.id) ?? 0), 0) }))
    .filter((c) => c.missing > 0);
}

/**
 * Lo que te falta de una lista: por cada carta, las copias de la lista menos las que tienes en tu colección.
 * Las cartas que ya completaste no salen. Es lo que va en la imagen para compartir ("ando buscando").
 */
export async function wantedFromList(userId: string, listId: string): Promise<Wanted | null> {
  const list = await prisma.cardList.findFirst({
    where: { id: listId, userId },
    select: {
      id: true, name: true,
      items: {
        orderBy: { addedAt: "asc" },
        select: { quantity: true, card: { select: cardSelect } },
      },
    },
  });
  if (!list) return null;
  return { kind: "lista", id: list.id, name: list.name, cards: await missingOf(userId, list.items), total: list.items.length };
}

/**
 * Lo que te falta para armar un deck: las copias del deck menos las que tienes en tu colección (igual que el "Faltan"
 * de la página del deck). Primero los Pokémon, luego entrenadores y energías, como se arma un deck.
 */
export async function wantedFromDeck(userId: string, deckId: string): Promise<Wanted | null> {
  const deck = await prisma.deck.findFirst({
    where: { id: deckId, userId },
    select: { id: true, name: true, cards: { select: { quantity: true, card: { select: { ...cardSelect, kind: true } } } } },
  });
  if (!deck) return null;
  const rows = [...deck.cards].sort((a, b) =>
    KIND_ORDER.indexOf(a.card.kind) - KIND_ORDER.indexOf(b.card.kind) || b.quantity - a.quantity || a.card.name.localeCompare(b.card.name, "es"));
  return { kind: "deck", id: deck.id, name: deck.name, cards: await missingOf(userId, rows), total: deck.cards.length };
}

/** Nombre del archivo al descargar: "ando-buscando-mi-lista.png". */
export const wantedFileName = (listName: string) =>
  `ando-buscando-${listName.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "lista"}.png`;
