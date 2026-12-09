import "server-only";
import { findCardByNumber, searchCatalog, type CatalogCard, type Language } from "@/lib/card-lookup";
import { SET_CODES } from "@/lib/set-codes";

// Importar una lista de cartas como la exporta Pokémon TCG Live:
//
//   Pokémon: 7
//   3 Mega Camerupt ex MEG 22
//   Entrenador: 13
//   4 Ultra Ball MEG 131
//   Energía: 1
//   8 Basic {R} Energy SVE 10
//   Cartas totales: 60
//
// Cada línea es "cantidad nombre código-del-set número". Los títulos de sección y el total se ignoran.

export const MAX_IMPORT_LINES = 80;

export type ParsedLine = { line: number; raw: string; qty: number; name: string; set: string; number: string };
export type ParseResult = { lines: ParsedLine[]; errors: { line: number; raw: string; reason: string }[] };

// "Pokémon: 7", "Entrenador: 13", "Trainer: 13", "Energía: 1", "Energy - 8", "Cartas totales: 60", "Total Cards: 60"…
const HEADER = /^(pok[eé]mon|entrenador(es)?|trainers?|energ[ií]as?|energy|cartas totales|total cards)\b\s*[:\-–]?\s*\d*\s*$/i;
// cantidad · nombre · código del set (SVI, PR-SV, BRS:TG…) · número (125, TG05, 010a…)
const CARD_LINE = /^(\d{1,2})\s*x?\s+(.+?)\s+([A-Z0-9]{2,6}(?:[-:][A-Z0-9]{1,4})?)\s+([A-Z]{0,3}\d{1,4}[a-z]?)$/i;

export function parseDeckList(text: string): ParseResult {
  const lines: ParsedLine[] = [];
  const errors: ParseResult["errors"] = [];
  text.split(/\r?\n/).forEach((original, i) => {
    // Formato viejo de TCG Online: "* 4 Ultra Ball SUM 135".
    const raw = original.trim().replace(/^\*\s*/, "");
    if (!raw || HEADER.test(raw) || raw.startsWith("##")) return;
    const m = raw.match(CARD_LINE);
    if (!m) {
      errors.push({ line: i + 1, raw, reason: "No entendí esta línea (debe ser: cantidad, nombre, set y número)." });
      return;
    }
    const qty = Number(m[1]);
    if (qty < 1) return;
    lines.push({ line: i + 1, raw, qty, name: m[2].trim(), set: m[3].toUpperCase(), number: m[4] });
  });
  return { lines, errors };
}

export type ResolvedLine = ParsedLine & { card: CatalogCard | null; note?: string };

/** El id del set en TCGdex para un código de TCG Live; "BRS" + "TG05" → la galería "swsh9tg". */
function setIdFor(code: string, number: string): string | null {
  const prefix = number.match(/^([A-Z]{2})\d/i)?.[1]?.toUpperCase();
  if (prefix && SET_CODES[`${code}:${prefix}`]) return SET_CODES[`${code}:${prefix}`];
  return SET_CODES[code] ?? null;
}

/**
 * Busca cada línea en el catálogo, en el idioma pedido. Si la carta no existe en español, se usa la de inglés (con aviso).
 * Si el código del set no se conoce, se busca por nombre y número.
 */
async function resolveOne(language: Language, l: ParsedLine): Promise<ResolvedLine> {
  const setId = setIdFor(l.set, l.number);
  const tryLanguages: Language[] = language === "ES" ? ["ES", "EN"] : ["EN"];
  try {
    if (setId) {
      for (const lang of tryLanguages) {
        const card = await findCardByNumber(lang, setId, l.number);
        if (card) return { ...l, card, note: lang !== language ? "No está en español: se usa la de inglés." : undefined };
      }
    }
    // Código desconocido (o el número no coincide): por nombre y número, primero en inglés, que es como viene la lista.
    for (const lang of tryLanguages.includes("EN") ? ["EN" as const, ...tryLanguages.filter((x) => x !== "EN")] : tryLanguages) {
      const { cards } = await searchCatalog(lang, `${l.name} ${l.number}`);
      if (cards.length > 0) {
        // Encontrada en inglés por nombre: si se pidió español, la misma carta (mismo id) en español, si existe.
        let card = cards[0];
        let note = setId ? undefined : `Set “${l.set}” desconocido: se buscó por nombre y número.`;
        if (lang !== language) {
          const same = await findCardByNumber(language, card.externalId.slice(0, card.externalId.lastIndexOf("-")), card.number);
          if (same) card = same;
          else note = "No está en español: se usa la de inglés.";
        }
        return { ...l, card, note };
      }
    }
    return { ...l, card: null, note: setId ? "No está en el catálogo." : `No conozco el set “${l.set}” y no la encontré por nombre.` };
  } catch {
    return { ...l, card: null, note: "El catálogo no respondió: intenta de nuevo." };
  }
}

/** Resuelve todas las líneas, de a 6 en paralelo. */
export async function resolveDeckList(language: Language, lines: ParsedLine[]): Promise<ResolvedLine[]> {
  const out: ResolvedLine[] = new Array(lines.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (next < lines.length) {
        const i = next++;
        out[i] = await resolveOne(language, lines[i]);
      }
    }),
  );
  return out;
}
