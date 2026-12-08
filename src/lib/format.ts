// Formato de precios. Los precios del catálogo son de referencia (mercado de TCGplayer en USD, Cardmarket en EUR).

const usdFmt = new Intl.NumberFormat("es-CR", { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eurFmt = new Intl.NumberFormat("es-CR", { style: "currency", currency: "EUR", currencyDisplay: "narrowSymbol", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const usd = (n: number) => usdFmt.format(n);
export const eur = (n: number) => eurFmt.format(n);

export const VARIANT_LABEL: Record<string, string> = {
  normal: "normal", holofoil: "holo", reverseHolofoil: "reverse holo",
  "1stEditionNormal": "1.ª edición", "1stEditionHolofoil": "1.ª edición holo", unlimitedHolofoil: "holo unlimited",
};
export const variantLabel = (v: string | null | undefined) => (v ? VARIANT_LABEL[v] ?? v : "");

/** Precio por copia para mostrar: en dólares si hay; si no, el de Cardmarket en euros. */
export function priceText(p: { priceUsd: number | null; priceEur: number | null }): string {
  if (p.priceUsd != null) return usd(p.priceUsd);
  if (p.priceEur != null) return eur(p.priceEur);
  return "Sin precio";
}

/**
 * Suma de valores en dólares. Las cartas sin precio en dólares no se suman: se cuentan aparte (sinPrecio)
 * para avisar que el total queda corto.
 */
export function sumUsd(rows: { qty: number; priceUsd: number | null }[]) {
  let total = 0, sinPrecio = 0;
  for (const r of rows) {
    if (r.qty <= 0) continue;
    if (r.priceUsd == null) sinPrecio += r.qty;
    else total += r.qty * r.priceUsd;
  }
  return { total, sinPrecio };
}

/** "hace 3 h", "hace 2 días"… */
export function ago(d: Date | null | undefined): string {
  if (!d) return "nunca";
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const days = Math.round(h / 24);
  return `hace ${days} ${days === 1 ? "día" : "días"}`;
}
