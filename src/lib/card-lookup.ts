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

async function getCard(language: Language, id: string): Promise<CatalogCard | null> {
  if (!/^[a-z0-9.-]+-[a-z0-9]+$/i.test(id)) return null;
  const card = (await getJson(`${tcgdex(language)}/cards/${encodeURIComponent(id)}`)) as DexCard | null;
  return card && !(card.image ?? "").includes("/tcgp/") ? fromDex(language, card) : null;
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

/** "sv03-125" (o "sv3-125") → esa carta; "pikachu 57" → nombre + número; "charizard ex", "poción" → por nombre. */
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
  if (name.length < 2) return { cards: [], total: 0 };

  // TCGdex devuelve todas las coincidencias en una sola respuesta corta (id, nombre, imagen): se ordenan y se pagina aquí.
  const url = `${tcgdex(language)}/cards?${new URLSearchParams({ name, "pagination:itemsPerPage": "5000" })}`;
  const [list, { order, pocket }] = await Promise.all([getJson(url) as Promise<DexBrief[] | null>, getSetInfo(language)]);
  const sameNumber = (localId: string) =>
    !number || localId.toLowerCase() === number || (/^\d+$/.test(number) && Number(localId) === Number(number));
  const briefs = (list ?? [])
    .filter((c) => !isPocket(c, pocket) && sameNumber(c.localId))
    .sort((a, b) => (order.get(setIdOf(b.id)) ?? -1) - (order.get(setIdOf(a.id)) ?? -1));
  const slice = briefs.slice((page - 1) * SEARCH_PAGE_SIZE, page * SEARCH_PAGE_SIZE);

  // El listado no trae set, rareza, tipo ni precio: se pide el detalle de las de esta página (en paralelo).
  const cards = await Promise.all(slice.map((b) => getCard(language, b.id).catch(() => null)));
  return { cards: cards.filter((c): c is CatalogCard => c !== null), total: briefs.length };
}

// ---------- API común ----------

/** Busca en el catálogo; page empieza en 1 y trae SEARCH_PAGE_SIZE cartas. */
export const searchCatalog = (language: Language, input: string, page = 1): Promise<SearchPage> =>
  searchDex(language, input, page);

/** Vuelve a pedir la carta al catálogo: al guardar no se confía en lo que mande el navegador. */
export const getCatalogCard = (language: Language, externalId: string) => getCard(language, externalId);
