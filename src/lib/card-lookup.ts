import "server-only";
import type { CardKind } from "@/generated/prisma/enums";

// Catálogos de donde salen los datos y el arte de las cartas (los mismos de Cartón Fino):
//  - Español (ES): TCGdex (api.tcgdex.net).
//  - Inglés (EN): pokemontcg.io (API v2). Una clave en POKEMONTCG_API_KEY sube el límite, pero no es obligatoria.

export type Language = "EN" | "ES";
export const LANGUAGES: Language[] = ["ES", "EN"];

export type CatalogCard = {
  language: Language;
  externalId: string;
  name: string;
  setName: string;
  number: string;
  rarity: string;
  kind: CardKind;
  imageUrl: string | null; // imagen grande
  thumbUrl: string | null; // miniatura
  price: CardPrice;
};

/** Precio de referencia por copia: TCGplayer (USD) de la versión base de la carta, y Cardmarket (EUR) de respaldo. */
export type CardPrice = { usd: number | null; variant: string | null; eur: number | null };

/** Una página de resultados de búsqueda. */
export type SearchPage = { cards: CatalogCard[]; total: number };
export const SEARCH_PAGE_SIZE = 30;

// Versión base primero: si la carta existe en normal, ese es su precio; si no, holo, reverse…
const VARIANT_ORDER = ["normal", "holofoil", "reverseHolofoil", "1stEditionNormal", "1stEditionHolofoil", "unlimitedHolofoil"];
const VARIANT_ALIASES: Record<string, string> = {
  "reverse-holofoil": "reverseHolofoil", "1st-edition": "1stEditionNormal", "1st-edition-normal": "1stEditionNormal",
  "1st-edition-holofoil": "1stEditionHolofoil", "unlimited-holofoil": "unlimitedHolofoil",
};
type TcgPrices = Record<string, { marketPrice?: number | null; midPrice?: number | null; market?: number | null; mid?: number | null } | string | number | null | undefined>;

function pickUsd(prices: TcgPrices | null | undefined): { usd: number | null; variant: string | null } {
  const found = new Map<string, number>();
  for (const [key, p] of Object.entries(prices ?? {})) {
    if (!p || typeof p !== "object") continue; // "unit", "updated"…
    const value = p.marketPrice ?? p.market ?? p.midPrice ?? p.mid ?? null;
    if (typeof value === "number" && value > 0) found.set(VARIANT_ALIASES[key] ?? key, value);
  }
  for (const v of VARIANT_ORDER) if (found.has(v)) return { usd: found.get(v)!, variant: v };
  const first = found.entries().next().value;
  return first ? { usd: first[1], variant: first[0] } : { usd: null, variant: null };
}

const positive = (...xs: unknown[]) => {
  for (const x of xs) if (typeof x === "number" && x > 0) return x;
  return null;
};

const TIMEOUT = 15_000;
const RETRY_DELAYS = [300, 800, 1500, 2500]; // pokemontcg.io falla seguido con 500/502 que se arreglan al reintentar

async function getJson(url: string, headers: Record<string, string>): Promise<unknown | null> {
  for (let attempt = 0; ; attempt++) {
    let res: Response | undefined;
    try {
      res = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
    } catch (e) {
      if (attempt >= RETRY_DELAYS.length) throw e; // red caída o tiempo agotado
    }
    if (res) {
      if (res.status === 404) return null;
      if (res.ok) return res.json();
      const retryable = res.status >= 500 || res.status === 429;
      if (!retryable || attempt >= RETRY_DELAYS.length) throw new Error(`El catálogo respondió ${res.status}`);
    }
    await new Promise((r) => setTimeout(r, RETRY_DELAYS[attempt]));
  }
}

// ---------- Tipo de carta ----------

const norm = (s?: string) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** TCGdex en español: category = Pokémon | Entrenador | Energía; trainerType = Objeto | Partidario | Estadio | Herramienta; energyType = Básico | Especial. */
function dexKind(c: { category?: string; trainerType?: string; energyType?: string }): CardKind {
  const cat = norm(c.category);
  if (cat.startsWith("energ")) return norm(c.energyType).startsWith("especial") ? "SPECIAL_ENERGY" : "BASIC_ENERGY";
  if (cat.startsWith("entrenador") || cat.startsWith("trainer")) {
    const t = norm(c.trainerType);
    if (t.includes("partidario") || t.includes("supporter")) return "SUPPORTER";
    if (t.includes("estadio") || t.includes("stadium")) return "STADIUM";
    if (t.includes("herramienta") || t.includes("tool")) return "TOOL";
    if (t.includes("objeto") || t.includes("item")) return "ITEM";
    return "TRAINER_OTHER";
  }
  return "POKEMON";
}

/** pokemontcg.io: supertype = Pokémon | Trainer | Energy; subtypes = Item | Supporter | Stadium | Pokémon Tool | Basic | Special… */
function ptcgKind(supertype?: string, subtypes: string[] = []): CardKind {
  const sub = subtypes.map(norm);
  const st = norm(supertype);
  if (st === "energy") return sub.includes("special") ? "SPECIAL_ENERGY" : "BASIC_ENERGY";
  if (st === "trainer") {
    if (sub.includes("supporter")) return "SUPPORTER";
    if (sub.includes("stadium")) return "STADIUM";
    if (sub.some((s) => s.includes("tool"))) return "TOOL";
    if (sub.includes("item")) return "ITEM";
    return "TRAINER_OTHER";
  }
  return "POKEMON";
}

// ---------- Inglés: pokemontcg.io ----------

type PtcgCard = {
  id: string; name: string; number: string; rarity?: string; supertype?: string; subtypes?: string[];
  set: { id: string; name: string };
  images?: { small?: string; large?: string };
  tcgplayer?: { prices?: TcgPrices };
  cardmarket?: { prices?: { trendPrice?: number | null; averageSellPrice?: number | null } };
};

const PTCG = "https://api.pokemontcg.io/v2/cards";
const ptcgHeaders = (): Record<string, string> =>
  process.env.POKEMONTCG_API_KEY ? { "X-Api-Key": process.env.POKEMONTCG_API_KEY } : {};
const SELECT = "id,name,number,rarity,set,images,supertype,subtypes,tcgplayer,cardmarket";

function fromPtcg(c: PtcgCard): CatalogCard {
  return {
    language: "EN",
    externalId: c.id,
    name: c.name,
    setName: c.set.name,
    number: c.number,
    rarity: c.rarity ?? "Sin rareza",
    kind: ptcgKind(c.supertype, c.subtypes),
    imageUrl: c.images?.large ?? c.images?.small ?? null,
    thumbUrl: c.images?.small ?? c.images?.large ?? null,
    price: { ...pickUsd(c.tcgplayer?.prices), eur: positive(c.cardmarket?.prices?.trendPrice, c.cardmarket?.prices?.averageSellPrice) },
  };
}

/** "sv3-125" o "sv3 125" → esa carta; "charizard ex 125" → nombre + número; "charizard ex" → por nombre. */
function ptcgQuery(input: string): string | null {
  const text = input.trim().toLowerCase();
  const direct = text.match(/^([a-z]+[0-9]+[a-z0-9.]*)[\s-]+([a-z]*[0-9]+[a-z]*)$/);
  if (direct) return `id:${direct[1]}-${direct[2]}`;

  const words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  let number: string | undefined;
  if (words.length > 1 && /^[a-z]{0,3}\d+[a-z]?$/.test(words.at(-1)!)) number = words.pop();
  if (words.length === 0) return null;
  const parts = words.map((w) => `name:${w}*`);
  if (number) parts.push(`number:${number}`);
  return parts.join(" ");
}

async function searchEnglish(input: string, page: number): Promise<SearchPage> {
  const q = ptcgQuery(input);
  if (!q) return { cards: [], total: 0 };
  const params = { q, page: String(page), pageSize: String(SEARCH_PAGE_SIZE), orderBy: "-set.releaseDate", select: SELECT };
  const json = (await getJson(`${PTCG}?${new URLSearchParams(params)}`, ptcgHeaders())) as { data?: PtcgCard[]; totalCount?: number } | null;
  const cards = (json?.data ?? []).map(fromPtcg);
  return { cards, total: json?.totalCount ?? cards.length };
}

async function getEnglish(id: string): Promise<CatalogCard | null> {
  if (!/^[a-z0-9.]+-[a-z0-9]+$/i.test(id)) return null;
  const json = (await getJson(`${PTCG}/${encodeURIComponent(id)}?select=${SELECT}`, ptcgHeaders())) as { data?: PtcgCard } | null;
  return json?.data ? fromPtcg(json.data) : null;
}

// ---------- Español: TCGdex ----------

const TCGDEX = "https://api.tcgdex.net/v2/es";

type DexBrief = { id: string; localId: string; name: string; image?: string };
type DexCard = DexBrief & {
  rarity?: string; category?: string; trainerType?: string; energyType?: string;
  set: { id: string; name: string };
  pricing?: { tcgplayer?: TcgPrices | null; cardmarket?: { trend?: number | null; avg?: number | null; "trend-holo"?: number | null; "avg-holo"?: number | null } | null } | null;
};

// TCGdex también trae las cartas del juego de celular (TCG Pocket); no son cartas físicas.
const isPocket = (c: { image?: string }) => (c.image ?? "").includes("/tcgp/");

// Orden de los sets (la lista de TCGdex viene del más viejo al más nuevo), para mostrar primero lo reciente.
let setOrder: { at: number; order: Map<string, number> } | undefined;
async function getSetOrder(): Promise<Map<string, number>> {
  if (setOrder && Date.now() - setOrder.at < 12 * 60 * 60 * 1000) return setOrder.order;
  const sets = ((await getJson(`${TCGDEX}/sets`, {})) as { id: string }[] | null) ?? [];
  setOrder = { at: Date.now(), order: new Map(sets.map((x, i) => [x.id, i])) };
  return setOrder.order;
}
const setIdOf = (cardId: string) => cardId.slice(0, cardId.lastIndexOf("-"));

function fromDex(c: DexCard): CatalogCard {
  return {
    language: "ES",
    externalId: c.id,
    name: c.name,
    setName: c.set.name,
    number: c.localId,
    rarity: c.rarity ?? "Sin rareza",
    kind: dexKind(c),
    imageUrl: c.image ? `${c.image}/high.webp` : null,
    thumbUrl: c.image ? `${c.image}/low.webp` : null,
    price: {
      ...pickUsd(c.pricing?.tcgplayer),
      eur: positive(c.pricing?.cardmarket?.trend, c.pricing?.cardmarket?.avg, c.pricing?.cardmarket?.["trend-holo"], c.pricing?.cardmarket?.["avg-holo"]),
    },
  };
}

async function getSpanish(id: string): Promise<CatalogCard | null> {
  if (!/^[a-z0-9.-]+-[a-z0-9]+$/i.test(id)) return null;
  const card = (await getJson(`${TCGDEX}/cards/${encodeURIComponent(id)}`, {})) as DexCard | null;
  return card && !isPocket(card) ? fromDex(card) : null;
}

/** "sv03-125" → esa carta; "pikachu 57" → nombre + número; "charizard ex", "poción" → por nombre en español. */
async function searchSpanish(input: string, page: number): Promise<SearchPage> {
  const text = input.trim().toLowerCase();

  const direct = text.match(/^([a-z]+[0-9]+[a-z0-9.]*)[\s-]+([a-z]*[0-9]+[a-z]*)$/);
  if (direct) {
    const [, set, num] = direct;
    // El número puede venir con ceros a la izquierda en TCGdex ("006"): se prueban las dos formas.
    for (const n of [...new Set([num, num.padStart(3, "0")])]) {
      const card = await getSpanish(`${set}-${n}`);
      if (card) return { cards: [card], total: 1 };
    }
  }

  const words = text.split(/\s+/).filter(Boolean);
  let number: string | undefined;
  if (words.length > 1 && /^[a-z]{0,3}\d+[a-z]?$/.test(words.at(-1)!)) number = words.pop();
  const name = words.join(" ");
  if (name.length < 2) return { cards: [], total: 0 };

  // TCGdex devuelve todas las coincidencias en una sola respuesta corta (id, nombre, imagen): se ordenan y se pagina aquí.
  const url = `${TCGDEX}/cards?${new URLSearchParams({ name, "pagination:itemsPerPage": "5000" })}`;
  const [list, order] = await Promise.all([getJson(url, {}) as Promise<DexBrief[] | null>, getSetOrder()]);
  const sameNumber = (localId: string) =>
    !number || localId.toLowerCase() === number || (/^\d+$/.test(number) && Number(localId) === Number(number));
  const briefs = (list ?? [])
    .filter((c) => !isPocket(c) && sameNumber(c.localId))
    .sort((a, b) => (order.get(setIdOf(b.id)) ?? -1) - (order.get(setIdOf(a.id)) ?? -1));
  const slice = briefs.slice((page - 1) * SEARCH_PAGE_SIZE, page * SEARCH_PAGE_SIZE);

  // El listado no trae set, rareza, tipo ni precio: se pide el detalle de las de esta página (en paralelo).
  const cards = await Promise.all(slice.map((b) => getSpanish(b.id).catch(() => null)));
  return { cards: cards.filter((c): c is CatalogCard => c !== null), total: briefs.length };
}

// ---------- API común ----------

/** Busca en el catálogo; page empieza en 1 y trae SEARCH_PAGE_SIZE cartas. */
export const searchCatalog = (language: Language, input: string, page = 1): Promise<SearchPage> =>
  language === "ES" ? searchSpanish(input, page) : searchEnglish(input, page);

/** Vuelve a pedir la carta al catálogo: al guardar no se confía en lo que mande el navegador. */
export const getCatalogCard = (language: Language, externalId: string) =>
  language === "ES" ? getSpanish(externalId) : getEnglish(externalId);
