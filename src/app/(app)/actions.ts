"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { MIN_PASSWORD, createSession, hashPassword, requireUserAction, verifyPassword } from "@/lib/auth";
import { hit } from "@/lib/rate-limit";
import { ensureCard, ownedCounts, refreshPrices, savePricesFromSearch } from "@/lib/binder";
import { searchCatalog, LANGUAGES, type CatalogCard, type Language, type SearchPage } from "@/lib/card-lookup";
import { TAG_COLOR_NAMES, type TagColor } from "@/lib/tags";
import { isColorMode, isTheme } from "@/lib/themes";
import { MAX_IMPORT_LINES, parseDeckList, resolveDeckList } from "@/lib/deck-import";
import { Prisma } from "@/generated/prisma/client";

// Todas las acciones vuelven a comprobar la sesión y solo tocan filas del usuario que las pide.

const MAX_QTY = 999;
const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const int = (fd: FormData, k: string) => {
  const n = Number(String(fd.get(k) ?? "").trim());
  return Number.isInteger(n) ? n : NaN;
};
const languageOf = (v: FormDataEntryValue | null): Language | null =>
  LANGUAGES.includes(String(v) as Language) ? (String(v) as Language) : null;
const refresh = () => revalidatePath("/", "layout");
export type FormState = { ok?: string; error?: string };

const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

// ---------- Buscar en el catálogo ----------

export type SearchResult = CatalogCard & { owned: number };
export type SearchState = { results?: SearchResult[]; total?: number; page?: number; error?: string; query?: string; language?: Language };

/**
 * Búsqueda nueva, o con more=1 la página siguiente de la búsqueda anterior (se agrega a los resultados que ya hay).
 * El estado anterior viene del navegador: de él solo se toman los resultados ya mostrados; idioma y texto se validan otra vez.
 */
export async function searchCatalogAction(prev: SearchState, fd: FormData): Promise<SearchState> {
  const user = await requireUserAction();
  const more = fd.get("more") === "1";
  const language = more ? languageOf(prev.language ?? null) : languageOf(fd.get("language"));
  if (!language) return { error: "Elige el idioma de la carta." };
  const query = more ? String(prev.query ?? "").trim().slice(0, 120) : str(fd, "q", 120);
  if (query.length < 2) return { error: "Escribe al menos 2 letras.", query, language };
  const page = more ? Math.min(Math.max(Number(prev.page) || 1, 1) + 1, 200) : 1;
  const before = more && Array.isArray(prev.results) ? prev.results.slice(0, 6000) : [];

  let found: SearchPage;
  try {
    found = await searchCatalog(language, query, page);
  } catch (e) {
    console.error("Búsqueda en catálogo:", e);
    return { ...(more ? prev : {}), error: "El catálogo no respondió. Intenta de nuevo en un momento.", query, language };
  }
  await savePricesFromSearch(found.cards).catch(() => {});

  // Cuántas ya tienes de cada resultado.
  const known = await prisma.card.findMany({
    where: { language, externalId: { in: found.cards.map((c) => c.externalId) } },
    select: { id: true, externalId: true },
  });
  const owned = await ownedCounts(user.id, known.map((k) => k.id));
  const idOf = new Map(known.map((k) => [k.externalId, k.id]));
  const seen = new Set(before.map((c) => c.externalId));
  const fresh = found.cards
    .filter((c) => !seen.has(c.externalId))
    .map((c) => ({ ...c, owned: owned.get(idOf.get(c.externalId) ?? "") ?? 0 }));
  return { results: [...before, ...fresh], total: found.total, page, query, language };
}

// ---------- Precios ----------

/** Vuelve a pedir el precio de tus cartas que lleven más de una hora sin actualizarse. */
export async function refreshPricesAction(): Promise<FormState> {
  const user = await requireUserAction();
  const { updated, failed, pending } = await refreshPrices(user.id);
  refresh();
  if (updated === 0 && failed === 0) return { ok: "Los precios ya estaban al día." };
  const parts = [`${updated} ${updated === 1 ? "precio actualizado" : "precios actualizados"}`];
  if (failed) parts.push(`${failed} no respondieron (inténtalo de nuevo más tarde)`);
  if (pending) parts.push(`quedan ${pending}: vuelve a darle al botón`);
  return { ok: parts.join(" · ") + "." };
}

// ---------- Agregar desde el catálogo (a la colección, y opcionalmente a un deck y a una lista) ----------

export type AddState = { ok?: string; error?: string };

export async function addFromCatalogAction(_prev: AddState, fd: FormData): Promise<AddState> {
  const user = await requireUserAction();
  const language = languageOf(fd.get("language"));
  const externalId = str(fd, "externalId", 60);
  const qty = int(fd, "qty");
  const deckId = str(fd, "deckId", 40);
  const deckQty = deckId ? int(fd, "deckQty") : 0;
  const listId = str(fd, "listId", 40);

  if (!language) return { error: "Idioma no válido." };
  if (!(qty >= 0 && qty <= MAX_QTY)) return { error: `La cantidad debe estar entre 0 y ${MAX_QTY}.` };
  if (deckId && !(deckQty >= 1 && deckQty <= 60)) return { error: "Las copias para el deck deben estar entre 1 y 60." };
  if (qty === 0 && !deckId && !listId) return { error: "Pon una cantidad o elige un deck o una lista." };

  const [deck, list] = await Promise.all([
    deckId ? prisma.deck.findFirst({ where: { id: deckId, userId: user.id }, select: { id: true, name: true } }) : null,
    listId ? prisma.cardList.findFirst({ where: { id: listId, userId: user.id }, select: { id: true, name: true } }) : null,
  ]);
  if (deckId && !deck) return { error: "Ese deck no existe." };
  if (listId && !list) return { error: "Esa lista no existe." };

  let card: { id: string; name: string } | null;
  try {
    card = await ensureCard(language, externalId);
  } catch (e) {
    console.error("Carta del catálogo:", e);
    return { error: "El catálogo no respondió. Intenta de nuevo." };
  }
  if (!card) return { error: "Esa carta no existe en el catálogo." };

  const done: string[] = [];
  if (qty > 0) {
    const item = await prisma.collectionItem.upsert({
      where: { userId_cardId: { userId: user.id, cardId: card.id } },
      create: { userId: user.id, cardId: card.id, quantity: qty },
      update: { quantity: { increment: qty } },
      select: { quantity: true },
    });
    done.push(`+${qty} a tu colección (ahora tienes ${item.quantity})`);
  }
  if (deck) {
    await prisma.deckCard.upsert({
      where: { deckId_cardId: { deckId: deck.id, cardId: card.id } },
      create: { deckId: deck.id, cardId: card.id, quantity: deckQty },
      update: { quantity: { increment: deckQty } },
    });
    done.push(`×${deckQty} al deck “${deck.name}”`);
  }
  if (list) {
    await prisma.listItem.upsert({
      where: { listId_cardId: { listId: list.id, cardId: card.id } },
      create: { listId: list.id, cardId: card.id },
      update: {},
    });
    done.push(`a la lista “${list.name}”`);
  }
  refresh();
  return { ok: `${card.name}: ${done.join(", ")}.` };
}

// ---------- Colección ----------

/** Suma o resta copias (botones + y −). La fila se queda aunque llegue a 0, para no perder tags y notas. */
export async function adjustOwnedAction(fd: FormData) {
  const user = await requireUserAction();
  const cardId = str(fd, "cardId", 40);
  const delta = int(fd, "delta");
  if (!(delta === 1 || delta === -1)) return;
  if (!(await prisma.card.count({ where: { id: cardId } }))) return;
  const item = await prisma.collectionItem.upsert({
    where: { userId_cardId: { userId: user.id, cardId } },
    create: { userId: user.id, cardId, quantity: Math.max(delta, 0) },
    update: { quantity: { increment: delta } },
    select: { id: true, quantity: true },
  });
  if (item.quantity < 0) await prisma.collectionItem.update({ where: { id: item.id }, data: { quantity: 0 } });
  refresh();
}

export async function setOwnedAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const cardId = str(fd, "cardId", 40);
  const quantity = int(fd, "quantity");
  const notes = str(fd, "notes", 1000) || null;
  if (!(quantity >= 0 && quantity <= MAX_QTY)) return { error: `La cantidad debe estar entre 0 y ${MAX_QTY}.` };
  if (!(await prisma.card.count({ where: { id: cardId } }))) return { error: "Esa carta no existe." };
  await prisma.collectionItem.upsert({
    where: { userId_cardId: { userId: user.id, cardId } },
    create: { userId: user.id, cardId, quantity, notes },
    update: { quantity, notes },
  });
  refresh();
  return { ok: "Guardado." };
}

/** Quita la carta de la colección del todo (también sus tags). Los decks y listas que la usan no cambian. */
export async function removeFromCollectionAction(fd: FormData) {
  const user = await requireUserAction();
  await prisma.collectionItem.deleteMany({ where: { userId: user.id, cardId: str(fd, "cardId", 40) } });
  refresh();
}

// ---------- Tags ----------

const colorOf = (v: string): TagColor => (TAG_COLOR_NAMES.includes(v as TagColor) ? (v as TagColor) : "slate");

/** Crea un tag. Si viene cardId, además se lo pone a esa carta. */
export async function createTagAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const name = str(fd, "name", 40).replace(/\s+/g, " ");
  const color = colorOf(str(fd, "color", 20));
  const cardId = str(fd, "cardId", 40);
  if (!name) return { error: "Escribe el nombre del tag." };

  let tag: { id: string };
  try {
    tag = await prisma.tag.create({ data: { userId: user.id, name, color }, select: { id: true } });
  } catch (e) {
    if (!isUnique(e)) throw e;
    if (!cardId) return { error: `Ya tienes un tag “${name}”.` };
    tag = (await prisma.tag.findUniqueOrThrow({ where: { userId_name: { userId: user.id, name } }, select: { id: true } }));
  }
  if (cardId) await attachTag(user.id, cardId, tag.id);
  refresh();
  return { ok: `Tag “${name}” listo.` };
}

async function attachTag(userId: string, cardId: string, tagId: string) {
  if (!(await prisma.card.count({ where: { id: cardId } }))) return;
  const item = await prisma.collectionItem.upsert({
    where: { userId_cardId: { userId, cardId } },
    create: { userId, cardId, quantity: 0 },
    update: {},
    select: { id: true },
  });
  await prisma.collectionTag.upsert({ where: { itemId_tagId: { itemId: item.id, tagId } }, create: { itemId: item.id, tagId }, update: {} });
}

/** Pone o quita un tag de una carta. */
export async function toggleTagAction(fd: FormData) {
  const user = await requireUserAction();
  const cardId = str(fd, "cardId", 40);
  const tag = await prisma.tag.findFirst({ where: { id: str(fd, "tagId", 40), userId: user.id }, select: { id: true } });
  if (!tag) return;
  const item = await prisma.collectionItem.findUnique({ where: { userId_cardId: { userId: user.id, cardId } }, select: { id: true } });
  const has = item && (await prisma.collectionTag.count({ where: { itemId: item.id, tagId: tag.id } }));
  if (item && has) await prisma.collectionTag.delete({ where: { itemId_tagId: { itemId: item.id, tagId: tag.id } } });
  else await attachTag(user.id, cardId, tag.id);
  refresh();
}

export async function updateTagAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const name = str(fd, "name", 40).replace(/\s+/g, " ");
  if (!name) return { error: "El nombre no puede quedar vacío." };
  try {
    const { count } = await prisma.tag.updateMany({ where: { id: str(fd, "id", 40), userId: user.id }, data: { name, color: colorOf(str(fd, "color", 20)) } });
    if (!count) return { error: "Ese tag ya no existe." };
  } catch (e) {
    if (isUnique(e)) return { error: `Ya tienes un tag “${name}”.` };
    throw e;
  }
  refresh();
  return { ok: "Guardado." };
}

export async function deleteTagAction(fd: FormData) {
  const user = await requireUserAction();
  await prisma.tag.deleteMany({ where: { id: str(fd, "id", 40), userId: user.id } });
  refresh();
}

// ---------- Decks ----------

export async function createDeckAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const name = str(fd, "name", 80);
  if (!name) return { error: "Ponle nombre al deck." };
  const deck = await prisma.deck.create({ data: { userId: user.id, name }, select: { id: true } });
  refresh();
  redirect(`/decks/${deck.id}`);
}

export async function updateDeckAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const name = str(fd, "name", 80);
  if (!name) return { error: "El nombre no puede quedar vacío." };
  const { count } = await prisma.deck.updateMany({ where: { id: str(fd, "id", 40), userId: user.id }, data: { name, notes: str(fd, "notes", 2000) || null } });
  if (!count) return { error: "Ese deck ya no existe." };
  refresh();
  return { ok: "Guardado." };
}

export async function deleteDeckAction(fd: FormData) {
  const user = await requireUserAction();
  await prisma.deck.deleteMany({ where: { id: str(fd, "id", 40), userId: user.id } });
  refresh();
  redirect("/decks");
}

/** Suma o resta copias de una carta en un deck; a 0 sale del deck. Con delta "add" la mete (si no está) con 1 copia. */
export async function adjustDeckCardAction(fd: FormData) {
  const user = await requireUserAction();
  const deck = await prisma.deck.findFirst({ where: { id: str(fd, "deckId", 40), userId: user.id }, select: { id: true } });
  const cardId = str(fd, "cardId", 40);
  const delta = int(fd, "delta");
  if (!deck || !(delta === 1 || delta === -1)) return;
  if (!(await prisma.card.count({ where: { id: cardId } }))) return;
  const key = { deckId_cardId: { deckId: deck.id, cardId } };
  const current = await prisma.deckCard.findUnique({ where: key, select: { quantity: true } });
  const next = Math.min((current?.quantity ?? 0) + delta, 60);
  if (next <= 0) await prisma.deckCard.deleteMany({ where: { deckId: deck.id, cardId } });
  else await prisma.deckCard.upsert({ where: key, create: { deckId: deck.id, cardId, quantity: next }, update: { quantity: next } });
  refresh();
}

/** Desde la ficha de una carta: la mete en un deck con N copias (suma si ya estaba). */
export async function addCardToDeckAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const deck = await prisma.deck.findFirst({ where: { id: str(fd, "deckId", 40), userId: user.id }, select: { id: true, name: true } });
  const cardId = str(fd, "cardId", 40);
  const qty = int(fd, "qty");
  if (!deck) return { error: "Elige un deck." };
  if (!(qty >= 1 && qty <= 60)) return { error: "Entre 1 y 60 copias." };
  if (!(await prisma.card.count({ where: { id: cardId } }))) return { error: "Esa carta no existe." };
  await prisma.deckCard.upsert({
    where: { deckId_cardId: { deckId: deck.id, cardId } },
    create: { deckId: deck.id, cardId, quantity: qty },
    update: { quantity: { increment: qty } },
  });
  refresh();
  return { ok: `Agregada a “${deck.name}”.` };
}

// ---------- Listas ----------

export async function createListAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const name = str(fd, "name", 80);
  if (!name) return { error: "Ponle nombre a la lista." };
  const list = await prisma.cardList.create({ data: { userId: user.id, name, description: str(fd, "description", 500) || null }, select: { id: true } });
  refresh();
  redirect(`/listas/${list.id}`);
}

export async function updateListAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const name = str(fd, "name", 80);
  if (!name) return { error: "El nombre no puede quedar vacío." };
  const { count } = await prisma.cardList.updateMany({ where: { id: str(fd, "id", 40), userId: user.id }, data: { name, description: str(fd, "description", 500) || null } });
  if (!count) return { error: "Esa lista ya no existe." };
  refresh();
  return { ok: "Guardado." };
}

export async function deleteListAction(fd: FormData) {
  const user = await requireUserAction();
  await prisma.cardList.deleteMany({ where: { id: str(fd, "id", 40), userId: user.id } });
  refresh();
  redirect("/listas");
}

/** Suma o resta copias de una carta en una lista; a 0 sale de la lista. */
export async function adjustListItemAction(fd: FormData) {
  const user = await requireUserAction();
  const list = await prisma.cardList.findFirst({ where: { id: str(fd, "listId", 40), userId: user.id }, select: { id: true } });
  const cardId = str(fd, "cardId", 40);
  const delta = int(fd, "delta");
  if (!list || !(delta === 1 || delta === -1)) return;
  if (!(await prisma.card.count({ where: { id: cardId } }))) return;
  const key = { listId_cardId: { listId: list.id, cardId } };
  const current = await prisma.listItem.findUnique({ where: key, select: { quantity: true } });
  const next = Math.min((current?.quantity ?? 0) + delta, MAX_QTY);
  if (next <= 0) await prisma.listItem.deleteMany({ where: { listId: list.id, cardId } });
  else await prisma.listItem.upsert({ where: key, create: { listId: list.id, cardId, quantity: next }, update: { quantity: next } });
  refresh();
}

export async function addCardToListAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const list = await prisma.cardList.findFirst({ where: { id: str(fd, "listId", 40), userId: user.id }, select: { id: true, name: true } });
  const cardId = str(fd, "cardId", 40);
  if (!list) return { error: "Elige una lista." };
  if (!(await prisma.card.count({ where: { id: cardId } }))) return { error: "Esa carta no existe." };
  await prisma.listItem.upsert({
    where: { listId_cardId: { listId: list.id, cardId } },
    create: { listId: list.id, cardId },
    update: {},
  });
  refresh();
  return { ok: `Agregada a “${list.name}”.` };
}

// ---------- Cuenta ----------

/** Cambia la contraseña. Cierra todas las sesiones de la cuenta (también en otros dispositivos) y abre una nueva en este. */
export async function changePasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const current = String(fd.get("current") ?? "").slice(0, 200);
  const next = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (!(await hit(`password:${user.id}`, 5, 15 * 60 * 1000))) return { error: "Demasiados intentos. Espera 15 minutos." };

  const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(row.passwordHash, current))) return { error: "La contraseña actual no es correcta." };
  if (next.length < MIN_PASSWORD) return { error: `La nueva debe tener al menos ${MIN_PASSWORD} caracteres.` };
  if (next.length > 200) return { error: "La nueva es demasiado larga." };
  if (next !== confirm) return { error: "Las contraseñas nuevas no coinciden." };
  if (next === current) return { error: "La nueva es igual a la actual." };

  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  await prisma.session.deleteMany({ where: { userId: user.id } });
  await createSession(user.id);
  return { ok: "Listo: contraseña cambiada. Las demás sesiones se cerraron." };
}

/** Guarda el modo claro / oscuro / automático del usuario. */
export async function setColorModeAction(fd: FormData) {
  const user = await requireUserAction();
  const colorMode = fd.get("colorMode");
  if (!isColorMode(colorMode)) return;
  await prisma.user.update({ where: { id: user.id }, data: { colorMode } });
  refresh();
}

/** Guarda el tema de color del usuario (se ve en todas sus pantallas y dispositivos). */
export async function setThemeAction(fd: FormData) {
  const user = await requireUserAction();
  const theme = fd.get("theme");
  if (!isTheme(theme)) return;
  await prisma.user.update({ where: { id: user.id }, data: { theme } });
  refresh();
}

// ---------- Importar una lista (formato de Pokémon TCG Live) ----------

export type ImportRow = {
  line: number; raw: string; qty: number; note?: string;
  card: { language: Language; externalId: string; name: string; setName: string; number: string; thumbUrl: string | null } | null;
};
export type ImportPreview = { text?: string; language?: Language; rows?: ImportRow[]; errors?: { line: number; raw: string; reason: string }[]; error?: string };

/** Paso 1: lee la lista y busca cada carta en el catálogo, sin guardar nada. */
export async function previewImportAction(_prev: ImportPreview, fd: FormData): Promise<ImportPreview> {
  const user = await requireUserAction();
  // Cada revisión hace muchas consultas al catálogo: máximo 30 cada 10 minutos por usuario.
  if (!(await hit(`import:${user.id}`, 30, 10 * 60 * 1000))) return { error: "Revisaste muchas listas seguidas. Espera unos minutos." };
  // El navegador manda los saltos de línea como \r\n: se dejan en \n, igual que en la pantalla, para poder compararlos.
  const text = String(fd.get("text") ?? "").replace(/\r\n?/g, "\n").slice(0, 10_000);
  const language = languageOf(fd.get("language"));
  if (!language) return { text, error: "Elige el idioma de las cartas." };
  const { lines, errors } = parseDeckList(text);
  if (lines.length === 0) return { text, language, errors, error: "No encontré ninguna carta en la lista." };
  if (lines.length > MAX_IMPORT_LINES) return { text, language, error: `La lista tiene ${lines.length} líneas: el máximo es ${MAX_IMPORT_LINES}.` };
  const resolved = await resolveDeckList(language, lines);
  await savePricesFromSearch(resolved.flatMap((r) => (r.card ? [r.card] : []))).catch(() => {});
  const rows: ImportRow[] = resolved.map((r) => ({
    line: r.line, raw: r.raw, qty: r.qty, note: r.note,
    card: r.card && { language: r.card.language, externalId: r.card.externalId, name: r.card.name, setName: r.card.setName, number: r.card.number, thumbUrl: r.card.thumbUrl },
  }));
  return { text, language, rows, errors };
}

/**
 * Paso 2: guarda las cartas revisadas. Destino: tu colección, un deck nuevo o uno que ya tienes (en los decks,
 * opcionalmente también suma las copias a la colección). Las cartas se vuelven a pedir al catálogo (no se confía en el navegador).
 */
export async function importCardsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserAction();
  const dest = str(fd, "dest", 20);
  const alsoCollection = fd.get("alsoCollection") === "1";

  // Cartas: "IDIOMA|id|cantidad", una por campo; la misma carta repetida se suma.
  const wanted = new Map<string, { language: Language; externalId: string; qty: number }>();
  for (const v of fd.getAll("item").slice(0, MAX_IMPORT_LINES)) {
    const [l, externalId, q] = String(v).split("|");
    const language = languageOf(l);
    const qty = Number(q);
    if (!language || !externalId || externalId.length > 60 || !Number.isInteger(qty) || qty < 1 || qty > 60) continue;
    const key = `${language}|${externalId}`;
    const prev = wanted.get(key);
    wanted.set(key, { language, externalId, qty: Math.min((prev?.qty ?? 0) + qty, 60) });
  }
  if (wanted.size === 0) return { error: "No hay cartas para importar." };

  let deck: { id: string; name: string } | null = null;
  if (dest === "deck") {
    deck = await prisma.deck.findFirst({ where: { id: str(fd, "deckId", 40), userId: user.id }, select: { id: true, name: true } });
    if (!deck) return { error: "Elige un deck." };
  } else if (dest === "nuevo") {
    if (!str(fd, "deckName", 80)) return { error: "Ponle nombre al deck nuevo." };
  } else if (dest !== "coleccion") {
    return { error: "Elige a dónde importar." };
  }

  // Guardar las cartas en la tabla Card (de a 6 en paralelo).
  const items = [...wanted.values()];
  const ids: ({ id: string; qty: number } | null)[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < items.length) {
      const i = next++;
      const card = await ensureCard(items[i].language, items[i].externalId).catch(() => null);
      ids[i] = card && { id: card.id, qty: items[i].qty };
    }
  }));
  const cards = ids.filter((c): c is { id: string; qty: number } => c !== null);
  const failed = items.length - cards.length;
  if (cards.length === 0) return { error: "El catálogo no respondió. Intenta de nuevo." };

  if (dest === "nuevo") deck = await prisma.deck.create({ data: { userId: user.id, name: str(fd, "deckName", 80) }, select: { id: true, name: true } });
  const toCollection = dest === "coleccion" || alsoCollection;
  await prisma.$transaction([
    ...(toCollection ? cards.map((c) => prisma.collectionItem.upsert({
      where: { userId_cardId: { userId: user.id, cardId: c.id } },
      create: { userId: user.id, cardId: c.id, quantity: c.qty },
      update: { quantity: { increment: c.qty } },
    })) : []),
    ...(deck ? cards.map((c) => prisma.deckCard.upsert({
      where: { deckId_cardId: { deckId: deck.id, cardId: c.id } },
      create: { deckId: deck.id, cardId: c.id, quantity: c.qty },
      update: { quantity: { increment: c.qty } },
    })) : []),
  ]);
  refresh();

  const copies = cards.reduce((s, c) => s + c.qty, 0);
  const warn = failed ? ` ${failed} no se pudieron traer del catálogo: vuelve a importarlas.` : "";
  if (deck && !failed) redirect(`/decks/${deck.id}`);
  const where = deck ? `al deck “${deck.name}”${toCollection ? " y a tu colección" : ""}` : "a tu colección";
  return { ok: `Listo: ${copies} ${copies === 1 ? "copia" : "copias"} de ${cards.length} ${cards.length === 1 ? "carta" : "cartas"} ${where}.${warn}` };
}
