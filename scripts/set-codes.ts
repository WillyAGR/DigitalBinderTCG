// Genera src/lib/set-codes.ts: el código de set que usan las listas de Pokémon TCG Live (SVI, PAL, MEG…)
// → el id del set en TCGdex (sv01, sv02, me01…). Sirve para importar listas de decks.
// Volver a correrlo cuando salga un set nuevo:  npm run sets:codes
import { writeFileSync } from "node:fs";

const API = "https://api.tcgdex.net/v2/en";

// Códigos que TCG Live usa y que TCGdex no trae, o trae distinto.
const EXTRA: Record<string, string> = {
  "PR-SV": "svp", // promos Escarlata y Púrpura
  "PR-SW": "swshp", // promos Espada y Escudo
  "PR-SM": "smp", // promos Sol y Luna
  "PR-XY": "xyp",
  "PR-BLW": "bwp",
  "PR-ME": "mep",
};

async function getJson(url: string): Promise<unknown> {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(url);
      if (res.ok) return res.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
  }
  throw new Error(`TCGdex no respondió: ${url}`);
}

async function main() {
const sets = (await getJson(`${API}/sets`)) as { id: string }[];
const codes: Record<string, string> = {};
let next = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (next < sets.length) {
      const { id } = sets[next++];
      const set = (await getJson(`${API}/sets/${encodeURIComponent(id)}`)) as { abbreviation?: { official?: string } };
      const code = set.abbreviation?.official?.toUpperCase();
      if (!code) continue;
      if (codes[code] && codes[code] !== id) console.warn(`Código repetido ${code}: ${codes[code]} y ${id} (se queda el primero)`);
      else codes[code] = id;
    }
  }),
);
for (const [code, id] of Object.entries(EXTRA)) codes[code] ??= id;

const sorted = Object.fromEntries(Object.entries(codes).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(
  "src/lib/set-codes.ts",
  `// Generado por scripts/set-codes.ts (npm run sets:codes): no editar a mano.\n` +
    `// Código de set de Pokémon TCG Live → id del set en TCGdex. Los de subsets van como "BRS:TG" (galería de entrenadores).\n` +
    `export const SET_CODES: Record<string, string> = ${JSON.stringify(sorted, null, 2)};\n`,
);
console.log(`${Object.keys(sorted).length} códigos de set guardados en src/lib/set-codes.ts`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
