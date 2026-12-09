import "server-only";
import { prisma } from "@/lib/db";
import { getCatalogCard, type CatalogCard, type Language } from "@/lib/card-lookup";

/**
 * La pila: las copias que tienes y que no están puestas en ningún deck.
 *   tienes   = cantidad en tu colección
 *   enDecks  = suma de esa carta en todos tus decks
 *   pila     = tienes − enDecks (si es negativo, es 0)
 *   faltan   = enDecks − tienes (si es negativo, es 0): copias que tus decks piden y no tienes
 */
export type PileCount = { owned: number; inDecks: number; pile: number; missing: number };

export const pileOf = (owned: number, inDecks: number): PileCount => ({
  owned,
  inDecks,
  pile: Math.max(owned - inDecks, 0),
  missing: Math.max(inDecks - owned, 0),
});

/** Cuántas copias de cada carta tiene el usuario puestas en decks (cardId → total). */
export async function deckUsage(userId: string, cardIds?: string[], excludeDeckId?: string): Promise<Map<string, number>> {
  const rows = await prisma.deckCard.groupBy({
    by: ["cardId"],
    where: {
      deck: { userId, ...(excludeDeckId && { id: { not: excludeDeckId } }) },
      ...(cardIds && { cardId: { in: cardIds } }),
    },
    _sum: { quantity: true },
  });
  return new Map(rows.map((r) => [r.cardId, r._sum.quantity ?? 0]));
}

/** Cuántas copias tiene el usuario en su colección (cardId → cantidad). */
export async function ownedCounts(userId: string, cardIds?: string[]): Promise<Map<string, number>> {
  const rows = await prisma.collectionItem.findMany({
    where: { userId, ...(cardIds && { cardId: { in: cardIds } }) },
    select: { cardId: true, quantity: true },
  });
  return new Map(rows.map((r) => [r.cardId, r.quantity]));
}

const PRICE_MAX_AGE_MS = 24 * 60 * 60 * 1000; // un precio de más de un día se vuelve a pedir

const cardData = (c: CatalogCard) => ({
  name: c.name, setName: c.setName, number: c.number, rarity: c.rarity, kind: c.kind, imageUrl: c.imageUrl, thumbUrl: c.thumbUrl,
  priceUsd: c.price.usd, priceVariant: c.price.variant, priceEur: c.price.eur, priceUpdatedAt: new Date(),
});

/**
 * Guarda la carta del catálogo en la tabla Card y devuelve su id. Los datos salen del catálogo, no del navegador.
 * Si ya estaba y su precio es viejo, intenta refrescarlo (si el catálogo falla, se queda con lo guardado).
 */
export async function ensureCard(language: Language, externalId: string): Promise<{ id: string; name: string } | null> {
  const key = { language_externalId: { language, externalId } };
  const existing = await prisma.card.findUnique({ where: key, select: { id: true, name: true, priceUpdatedAt: true } });
  const fresh = existing?.priceUpdatedAt && Date.now() - existing.priceUpdatedAt.getTime() < PRICE_MAX_AGE_MS;
  if (existing && fresh) return { id: existing.id, name: existing.name };

  let c: CatalogCard | null;
  try {
    c = await getCatalogCard(language, externalId);
  } catch (e) {
    if (existing) return { id: existing.id, name: existing.name };
    throw e;
  }
  if (!c) return existing ? { id: existing.id, name: existing.name } : null;
  return prisma.card.upsert({ where: key, create: { language, externalId, ...cardData(c) }, update: cardData(c), select: { id: true, name: true } });
}

/** Guarda los precios que trajo una búsqueda en las cartas que ya están en la base (así se mantienen al día sin pedir nada extra). */
export async function savePricesFromSearch(cards: CatalogCard[]) {
  const now = new Date();
  await Promise.all(cards.map((c) =>
    prisma.card.updateMany({
      where: { language: c.language, externalId: c.externalId },
      data: {
        priceUsd: c.price.usd, priceVariant: c.price.variant, priceEur: c.price.eur, priceUpdatedAt: now,
        // Las cartas en español guardadas sin arte lo reciben aquí cuando el catálogo ya tiene uno (p. ej. el de la versión en inglés).
        ...(c.imageUrl && { imageUrl: c.imageUrl, thumbUrl: c.thumbUrl }),
      },
    }),
  ));
}

/**
 * Vuelve a pedir al catálogo el precio de las cartas del usuario (colección, decks y listas) que tengan más de `maxAgeMs`.
 * Va de a 6 en paralelo. Devuelve cuántas se actualizaron y cuántas fallaron.
 */
export async function refreshPrices(userId: string, maxAgeMs = 60 * 60 * 1000, limit = 400): Promise<{ updated: number; failed: number; pending: number }> {
  const stale = { OR: [{ priceUpdatedAt: null }, { priceUpdatedAt: { lt: new Date(Date.now() - maxAgeMs) } }] };
  const mine = { OR: [{ owned: { some: { userId } } }, { deckCards: { some: { deck: { userId } } } }, { listItems: { some: { list: { userId } } } }] };
  const where = { AND: [stale, mine] };
  const [cards, total] = await Promise.all([
    prisma.card.findMany({ where, select: { id: true, language: true, externalId: true }, take: limit, orderBy: { priceUpdatedAt: { sort: "asc", nulls: "first" } } }),
    prisma.card.count({ where }),
  ]);

  let updated = 0, failed = 0, next = 0;
  const worker = async () => {
    while (next < cards.length) {
      const card = cards[next++];
      try {
        const c = await getCatalogCard(card.language as Language, card.externalId);
        if (!c) { failed++; continue; }
        await prisma.card.update({ where: { id: card.id }, data: cardData(c) });
        updated++;
      } catch {
        failed++;
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { updated, failed, pending: Math.max(total - cards.length, 0) };
}
