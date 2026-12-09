import "server-only";
import type { CardKind } from "@/generated/prisma/enums";

// Catálogo de donde salen los datos, el arte y los precios de las cartas: TCGdex (api.tcgdex.net), en español o en inglés.
// No pide clave. Los ids son los mismos en los dos idiomas (p. ej. sv03-125), pero no todas las cartas existen en los dos.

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
const RETRY_DELAYS = [300, 800, 1500, 2500]; // TCGdex a veces responde 5xx ("no available server") y se arregla al reintentar

async function getJson(url: string): Promise<unknown | null> {
  for (let attempt = 0; ; attempt++) {
    let res: Response | undefined;
    try {
      res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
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

/**
 * category = Pokémon | Entrenador / Trainer | Energía / Energy;
 * trainerType = Objeto / Item | Partidario / Supporter | Estadio / Stadium | Herramienta / Tool;
 * energyType = Básico / Normal | Especial / Special.
 */
function dexKind(c: { category?: string; trainerType?: string; energyType?: string }): CardKind {
  const cat = norm(c.category);
  if (cat.startsWith("energ")) {
    const e = norm(c.energyType);
    return e.startsWith("especial") || e.startsWith("special") ? "SPECIAL_ENERGY" : "BASIC_ENERGY";
  }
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

// ---------- TCGdex ----------

const tcgdex = (language: Language) => `https://api.tcgdex.net/v2/${language === "ES" ? "es" : "en"}`;

type DexBrief = { id: string; localId: string; name: string; image?: string };
type DexCard = DexBrief & {
  rarity?: string; category?: string; trainerType?: string; energyType?: string;
  set: { id: string; name: string };
  pricing?: { tcgplayer?: TcgPrices | null; cardmarket?: { trend?: number | null; avg?: number | null; "trend-holo"?: number | null; "avg-holo"?: number | null } | null } | null;
};

const setIdOf = (cardId: string) => cardId.slice(0, cardId.lastIndexOf("-"));

// Orden de los sets (la lista de TCGdex viene del más viejo al más nuevo), para mostrar primero lo reciente,
// y los sets del juego de celular (TCG Pocket), que no son cartas físicas y se quitan de los resultados.
type SetInfo = { at: number; order: Map<string, number>; pocket: Set<string> };
const setInfo = new Map<Language, SetInfo>();
async function getSetInfo(language: Language): Promise<SetInfo> {
  const cached = setInfo.get(language);
  if (cached && Date.now() - cached.at < 12 * 60 * 60 * 1000) return cached;
  const [sets, pocketSerie] = await Promise.all([
    getJson(`${tcgdex(language)}/sets`) as Promise<{ id: string }[] | null>,
    getJson(`${tcgdex(language)}/series/tcgp`) as Promise<{ sets?: { id: string }[] } | null>,
  ]);
  const info = {
    at: Date.now(),
    order: new Map((sets ?? []).map((x, i) => [x.id, i])),
    pocket: new Set((pocketSerie?.sets ?? []).map((x) => x.id)),
  };
  setInfo.set(language, info);
  return info;
}
const isPocket = (c: { id: string; image?: string }, pocket: Set<string>) =>
  (c.image ?? "").includes("/tcgp/") || pocket.has(setIdOf(c.id));

function fromDex(language: Language, c: DexCard): CatalogCard {
  return {
    language,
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

/**
 * Índice de todas las cartas de un idioma (id, número, nombre, imagen): ~2 MB, se baja una vez y se guarda 12 horas.
 * Sirve para buscar por nombre sin importar tildes, mayúsculas ni guiones (el filtro de TCGdex exige la tilde exacta:
 * "pocion" no encuentra nada y "poción" sí), y para tomar el arte en inglés de las cartas que en español no traen imagen.
 */
type DexIndex = { at: number; cards: (DexBrief & { key: string })[]; byId: Map<string, DexBrief> };
const INDEX_TTL = 12 * 60 * 60 * 1000;
const indexes = new Map<Language, { at: number; promise: Promise<DexIndex> }>();

/** Para comparar nombres: sin tildes, en minúsculas y con cualquier signo convertido en espacio ("Mega-Charizard" → "mega charizard"). */
export const searchKey = (s: string) => norm(s).replace(/[^a-z0-9]+/g, " ").trim();

function getIndex(language: Language): Promise<DexIndex> {
  const cached = indexes.get(language);
  if (cached && Date.now() - cached.at < INDEX_TTL) return cached.promise;
  const promise = (getJson(`${tcgdex(language)}/cards`) as Promise<DexBrief[] | null>).then((list) => {
    if (!list?.length) throw new Error("El catálogo devolvió el índice vacío");
    return {
      at: Date.now(),
      cards: list.map((c) => ({ ...c, key: ` ${searchKey(c.name)} ` })),
      byId: new Map(list.map((c) => [c.id, c])),
    };
  });
  indexes.set(language, { at: Date.now(), promise });
  promise.catch(() => indexes.delete(language)); // si falla, el próximo intento lo vuelve a pedir
  return promise;
}

/** Arte en inglés de la misma carta (mismo id), para las cartas en español que no traen imagen. */
async function englishImage(id: string): Promise<string | undefined> {
  try {
    return (await getIndex("EN")).byId.get(id)?.image;
  } catch {
    return undefined;
  }
}

async function getCard(language: Language, id: string): Promise<CatalogCard | null> {
  if (!/^[a-z0-9.-]+-[a-z0-9]+$/i.test(id)) return null;
  const card = (await getJson(`${tcgdex(language)}/cards/${encodeURIComponent(id)}`)) as DexCard | null;
  if (!card || (card.image ?? "").includes("/tcgp/")) return null;
  if (!card.image && language === "ES") card.image = await englishImage(card.id);
  return fromDex(language, card);
}

/**
 * Formas en que se puede escribir el código de un set: tal cual ("sv03"), y la de pokemontcg.io,
 * que no pone el cero ni el punto ("sv3" → "sv03", "sv3pt5" → "sv03.5", "me2" → "me02").
 */
function setIdCandidates(set: string): string[] {
  const out = [set];
  const m = set.match(/^([a-z]+)(\d+)(?:pt(\d+))?$/);
  if (m) out.push(`${m[1]}${m[2].padStart(2, "0")}${m[3] ? `.${m[3]}` : ""}`);
  return [...new Set(out)];
}

/**
 * Las cartas cuyo nombre contiene todas las palabras buscadas (sin importar tildes ni orden).
 * Si en ese idioma no hay ninguna, se busca el nombre en el otro idioma y se devuelven las mismas cartas (mismo id)
 * en el idioma pedido: así "potion" en español encuentra "Poción", y "poción" en inglés encuentra "Potion".
 */
async function matchByName(language: Language, name: string): Promise<DexBrief[]> {
  const words = searchKey(name).split(" ").filter(Boolean);
  // Palabras de 1–2 letras ("ex", "v", "gx") tienen que ser palabra completa; las demás pueden ser parte de una ("chariz").
  const tests = words.map((w) => (w.length <= 2 ? ` ${w} ` : w));
  const matches = (idx: DexIndex) => idx.cards.filter((c) => tests.every((t) => c.key.includes(t)));
  try {
    const index = await getIndex(language);
    const found = matches(index);
    if (found.length > 0) return found;
    const other = await getIndex(language === "ES" ? "EN" : "ES").catch(() => null);
    if (!other) return [];
    return matches(other).flatMap((c) => index.byId.get(c.id) ?? []);
  } catch (e) {
    // Sin índice, se usa el filtro de TCGdex (pide la tilde exacta, pero algo encuentra).
    console.error("Índice del catálogo:", e);
    const url = `${tcgdex(language)}/cards?${new URLSearchParams({ name, "pagination:itemsPerPage": "5000" })}`;
    return ((await getJson(url)) as DexBrief[] | null) ?? [];
  }
}

/** "sv03-125" (o "sv3-125") → esa carta; "pikachu 57" → nombre + número; "charizard ex", "pocion" → por nombre. */
async function searchDex(language: Language, input: string, page: number): Promise<SearchPage> {
  const text = input.trim().toLowerCase();

  const direct = text.match(/^([a-z]+[0-9]+[a-z0-9.]*)[\s-]+([a-z]*[0-9]+[a-z]*)$/);
  if (direct) {
    const [, set, num] = direct;
    // El número puede venir con ceros a la izquierda en TCGdex ("006"): se prueban las dos formas.
    for (const s of setIdCandidates(set)) {
      for (const n of [...new Set([num, num.padStart(3, "0")])]) {
        const card = await getCard(language, `${s}-${n}`);
        if (card) return { cards: [card], total: 1 };
      }
    }
  }

  const words = text.split(/\s+/).filter(Boolean);
  let number: string | undefined;
  if (words.length > 1 && /^[a-z]{0,3}\d+[a-z]?$/.test(words.at(-1)!)) number = words.pop();
  const name = words.join(" ");
  if (searchKey(name).length < 2) return { cards: [], total: 0 };

  // Se ordenan y se paginan aquí: primero los nombres que empiezan con lo buscado ("charizard" antes que "dark charizard"),
  // y dentro de eso del set más nuevo al más viejo.
  const [list, { order, pocket }] = await Promise.all([matchByName(language, name), getSetInfo(language)]);
  const sameNumber = (localId: string) =>
    !number || localId.toLowerCase() === number || (/^\d+$/.test(number) && Number(localId) === Number(number));
  const start = ` ${searchKey(name)}`;
  const tier = (c: DexBrief) => (` ${searchKey(c.name)}`.startsWith(start) ? 0 : 1);
  const briefs = list
    .filter((c) => !isPocket(c, pocket) && sameNumber(c.localId))
    .sort((a, b) => tier(a) - tier(b) || (order.get(setIdOf(b.id)) ?? -1) - (order.get(setIdOf(a.id)) ?? -1));
  const slice = briefs.slice((page - 1) * SEARCH_PAGE_SIZE, page * SEARCH_PAGE_SIZE);

  // El listado no trae set, rareza, tipo ni precio: se pide el detalle de las de esta página (en paralelo).
  const cards = await Promise.all(slice.map((b) => getCard(language, b.id).catch(() => null)));
  return { cards: cards.filter((c): c is CatalogCard => c !== null), total: briefs.length };
}

// ---------- API común ----------

/** Busca en el catálogo; page empieza en 1 y trae SEARCH_PAGE_SIZE cartas. */
export const searchCatalog = (language: Language, input: string, page = 1): Promise<SearchPage> =>
  searchDex(language, input, page);

/**
 * Una carta por set de TCGdex y número impreso ("sv09", "21"). El número puede venir sin los ceros de TCGdex ("021"),
 * y en los subsets con letras ("TG05", "GG12").
 */
export async function findCardByNumber(language: Language, setId: string, number: string): Promise<CatalogCard | null> {
  const n = number.trim();
  const m = n.match(/^([a-z]*)(\d+)([a-z]?)$/i);
  const variants = m ? [n, `${m[1]}${m[2].padStart(3, "0")}${m[3]}`, `${m[1]}${m[2].padStart(2, "0")}${m[3]}`, `${m[1]}${Number(m[2])}${m[3]}`] : [n];
  for (const v of [...new Set(variants)]) {
    const card = await getCard(language, `${setId}-${v}`);
    if (card) return card;
  }
  return null;
}

/** Vuelve a pedir la carta al catálogo: al guardar no se confía en lo que mande el navegador. */
export const getCatalogCard = (language: Language, externalId: string) => getCard(language, externalId);
