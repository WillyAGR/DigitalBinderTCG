// Pasa las cartas en inglés guardadas con ids de pokemontcg.io ("sv3-125", "me2-87") a los ids de TCGdex ("sv03-125", "me02-087"),
// y les pone los datos, la imagen y el precio de TCGdex. Se puede correr varias veces: las que ya están bien no cambian.
// Uso (en PowerShell):  npm run cards:en-tcgdex            → solo muestra lo que haría
//                       npm run cards:en-tcgdex -- --aplicar  → hace los cambios
// Para la base de producción, pon antes su DATABASE_URL:  $env:DATABASE_URL="postgres://..."; npm run cards:en-tcgdex
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { getCatalogCard, searchCatalog, type CatalogCard } from "../src/lib/card-lookup";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const sameNumber = (a: string, b: string) => a.toLowerCase() === b.toLowerCase() || (/^\d+$/.test(a) && /^\d+$/.test(b) && Number(a) === Number(b));

type Saved = { externalId: string; name: string; setName: string; number: string };

/** Busca en TCGdex (inglés) la misma carta: primero por el código, luego por nombre + set + número. */
async function findInTcgdex(card: Saved): Promise<CatalogCard | null> {
  const matches = (c: CatalogCard | null) => c && norm(c.name) === norm(card.name) && sameNumber(c.number, card.number);

  // Por el código: sirve tal cual ("swsh9-151") o con el set escrito a lo TCGdex ("sv3" → "sv03"); searchCatalog prueba las dos.
  const byCode = await searchCatalog("EN", card.externalId.replace(/-([^-]+)$/, " $1"));
  if (byCode.cards.length === 1 && matches(byCode.cards[0])) return byCode.cards[0];

  // Por nombre y número; si sale más de una, se queda la del mismo set.
  const found: CatalogCard[] = [];
  for (let page = 1; ; page++) {
    const res = await searchCatalog("EN", `${card.name} ${card.number}`, page);
    found.push(...res.cards.filter(matches) as CatalogCard[]);
    if (page * 30 >= res.total) break;
  }
  const sameSet = found.filter((c) => norm(c.setName) === norm(card.setName));
  if (sameSet.length === 1) return sameSet[0];
  if (found.length === 1) return found[0];
  return null;
}

async function main() {
  const apply = process.argv.includes("--aplicar");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  const cards = await prisma.card.findMany({ where: { language: "EN" }, select: { id: true, externalId: true, name: true, setName: true, number: true }, orderBy: { name: "asc" } });
  console.log(`${cards.length} cartas en inglés. ${apply ? "Aplicando cambios." : "Solo revisión: agrega --aplicar para guardar."}\n`);

  let changed = 0, same = 0;
  const missing: string[] = [];
  for (const card of cards) {
    const label = `${card.name} · ${card.setName} #${card.number} (${card.externalId})`;
    let c = await getCatalogCard("EN", card.externalId).catch(() => null);
    if (!(c && norm(c.name) === norm(card.name))) c = await findInTcgdex(card).catch(() => null);
    if (!c) { missing.push(label); continue; }

    if (c.externalId !== card.externalId) {
      const taken = await prisma.card.findUnique({ where: { language_externalId: { language: "EN", externalId: c.externalId } }, select: { id: true } });
      if (taken && taken.id !== card.id) { missing.push(`${label}: ya hay otra carta guardada como ${c.externalId}`); continue; }
      console.log(`  ${label}  →  ${c.externalId} (${c.setName} #${c.number})`);
      changed++;
    } else {
      same++;
    }
    if (apply) {
      await prisma.card.update({
        where: { id: card.id },
        data: {
          externalId: c.externalId, name: c.name, setName: c.setName, number: c.number, rarity: c.rarity, kind: c.kind,
          imageUrl: c.imageUrl, thumbUrl: c.thumbUrl,
          priceUsd: c.price.usd, priceVariant: c.price.variant, priceEur: c.price.eur, priceUpdatedAt: new Date(),
        },
      });
    }
  }

  console.log(`\nCambian de id: ${changed}. Ya tenían el id de TCGdex: ${same}.${apply ? " Todas quedaron con datos y precio de TCGdex." : ""}`);
  if (missing.length) {
    console.log(`\nNo se encontraron en TCGdex (se quedan como están):`);
    for (const m of missing) console.log(`  - ${m}`);
  }
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
