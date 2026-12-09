import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { wantedFileName, type Wanted, type WantedCard } from "@/lib/wanted";
import { themeOf } from "@/lib/themes";

// Imagen "Ando buscando" de una lista o un deck: las cartas que te faltan, cuántas y en qué idioma, con los colores de tu tema.
// La sirven /listas/[id]/imagen y /decks/[id]/imagen; las pantallas …/compartir la muestran y la dejan descargar o mandar.

const WIDTH = 1080;
const PAD = 56;
const GAP = 22;
const MAX_CARDS = 60; // más que eso no se lee en un celular: se avisa cuántas quedaron fuera
const CARD_RATIO = 1024 / 733;

// Fuentes (Nunito, licencia OFL, en assets/fonts) y logo: no dependen de la petición, se leen una vez.
const fontsPromise = Promise.all([
  readFile(join(process.cwd(), "assets/fonts/nunito-latin-700.woff")),
  readFile(join(process.cwd(), "assets/fonts/nunito-latin-900.woff")),
]);
const logoPromise = readFile(join(process.cwd(), "public/logo.png")).then((b) => `data:image/png;base64,${b.toString("base64")}`);

const LANGUAGE = {
  ES: { label: "ESPAÑOL", bg: "#c2410c" },
  EN: { label: "INGLÉS", bg: "#1d4ed8" },
} as Record<string, { label: string; bg: string }>;

/**
 * El arte en PNG (el generador no lee WebP), ya bajado. Se intenta dos veces (TCGdex a veces tarda o responde 5xx);
 * si igual falla, sale el recuadro con el nombre y la imagen se genera igual.
 */
async function artOf(url: string | null): Promise<string | null> {
  if (!url) return null;
  const png = url.replace(/\.webp$/, ".png");
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(png, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
      if (res.status === 404) return null;
      if (res.ok) {
        const type = res.headers.get("content-type") ?? "image/png";
        if (!type.startsWith("image/png") && !type.startsWith("image/jpeg")) return null;
        return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  return null;
}

const columnsFor = (n: number) => (n <= 6 ? 3 : n <= 16 ? 4 : 5);

/** La imagen en PNG. Con ?descargar=1 en la URL, el navegador la guarda como archivo. */
export async function wantedImageResponse(req: Request, user: CurrentUser, list: Wanted): Promise<Response> {
  const theme = themeOf(user.theme);
  const shown = list.cards.slice(0, MAX_CARDS);
  const left = list.cards.length - shown.length;
  const copies = list.cards.reduce((n, c) => n + c.missing, 0);

  const cols = columnsFor(shown.length);
  const tileW = Math.floor((WIDTH - PAD * 2 - GAP * (cols - 1)) / cols);
  const artW = tileW - 20; // la tarjeta blanca tiene 10 de margen
  const artH = Math.round(artW * CARD_RATIO); // el arte con la proporción exacta de la carta, para que no se recorte
  const tileH = artH + 20 + 76;
  const rows = Math.max(Math.ceil(shown.length / cols), 1);
  const HEADER = 250;
  const FOOTER = left > 0 ? 150 : 110;
  const height = HEADER + rows * tileH + (rows - 1) * GAP + FOOTER;

  const [[bold, black], logo, arts] = await Promise.all([fontsPromise, logoPromise, Promise.all(shown.map((c) => artOf(c.thumbUrl)))]);
  const date = new Intl.DateTimeFormat("es-CR", { day: "numeric", month: "long", year: "numeric" }).format(new Date());

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: PAD, paddingBottom: 0, fontFamily: "Nunito", color: "white", backgroundImage: `linear-gradient(170deg, ${theme.ink} 0%, ${theme.ink2} 60%, ${theme.ink} 100%)` }}>
        {/* Encabezado */}
        <div style={{ display: "flex", alignItems: "center", gap: 28, height: HEADER - PAD - 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- es una imagen generada, no una página */}
          <img src={logo} width={120} height={120} alt="" style={{ borderRadius: 26, background: "#fdfefe" }} />
          <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 30, fontWeight: 900, letterSpacing: 6, color: theme.accent }}>ANDO BUSCANDO</div>
            <div style={{ fontSize: 58, fontWeight: 900, lineHeight: 1.05, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{list.name}</div>
            <div style={{ fontSize: 26, fontWeight: 700, opacity: 0.75, marginTop: 6 }}>
              {`${list.kind === "deck" ? "Para mi deck · " : ""}${user.name} · ${list.cards.length} ${list.cards.length === 1 ? "carta" : "cartas"} · ${copies} ${copies === 1 ? "copia" : "copias"}`}
            </div>
          </div>
        </div>

        {/* Cartas */}
        {shown.length === 0 ? (
          <div style={{ display: "flex", height: tileH, alignItems: "center", justifyContent: "center", fontSize: 36, fontWeight: 900, borderRadius: 24, background: "rgba(255,255,255,0.08)", marginTop: 20 }}>
            ¡Ya tienes todas estas cartas!
          </div>
        ) : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: GAP, marginTop: 20 }}>
            {shown.map((c, i) => <Tile key={c.id} card={c} art={arts[i]} width={tileW} artW={artW} artH={artH} height={tileH} theme={theme} />)}
          </div>
        )}

        {/* Pie */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", paddingBottom: 36, gap: 8 }}>
          {left > 0 && <div style={{ fontSize: 28, fontWeight: 900, color: theme.accent }}>{`…y ${left} ${left === 1 ? "carta más" : "cartas más"}`}</div>}
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, fontWeight: 700, opacity: 0.6 }}>
            <span>Digital TCG Binder</span>
            <span>{date}</span>
          </div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height,
      fonts: [
        { name: "Nunito", data: bold, weight: 700, style: "normal" },
        { name: "Nunito", data: black, weight: 900, style: "normal" },
      ],
      headers: {
        "Cache-Control": "private, no-store",
        // Con ?descargar=1 el navegador la guarda como archivo en vez de abrirla.
        "Content-Disposition": `${new URL(req.url).searchParams.has("descargar") ? "attachment" : "inline"}; filename="${wantedFileName(list.name)}"`,
      },
    },
  );
}

function Tile({ card, art, width, artW, artH, height, theme }: { card: WantedCard; art: string | null; width: number; artW: number; artH: number; height: number; theme: ReturnType<typeof themeOf> }) {
  const lang = LANGUAGE[card.language] ?? { label: card.language, bg: "#475569" };
  const small = width < 200;
  return (
    <div style={{ display: "flex", flexDirection: "column", width, height, borderRadius: 20, background: "white", color: "#0f172a", padding: 10, boxShadow: "0 10px 24px rgba(0,0,0,0.35)" }}>
      <div style={{ display: "flex", position: "relative", width: artW, height: artH }}>
        {art ? (
          // eslint-disable-next-line @next/next/no-img-element -- es una imagen generada, no una página
          <img src={art} width={artW} height={artH} alt="" style={{ borderRadius: 10 }} />
        ) : (
          <div style={{ display: "flex", width: "100%", height: "100%", borderRadius: 10, background: "#e2e8f0", alignItems: "center", justifyContent: "center", fontSize: 20, color: "#64748b", textAlign: "center", padding: 12 }}>{card.name}</div>
        )}
        {/* Cuántas */}
        <div style={{ position: "absolute", top: -4, right: -4, display: "flex", alignItems: "center", justifyContent: "center", minWidth: small ? 54 : 64, height: small ? 54 : 64, paddingLeft: 10, paddingRight: 10, borderRadius: 999, background: theme.brand, color: theme.onBrand, fontSize: small ? 28 : 34, fontWeight: 900, border: "4px solid white" }}>
          {`×${card.missing}`}
        </div>
        {/* Idioma */}
        <div style={{ position: "absolute", bottom: 8, left: 8, display: "flex", padding: "4px 12px", borderRadius: 999, background: lang.bg, color: "white", fontSize: small ? 15 : 18, fontWeight: 900, letterSpacing: 1.5, border: "2px solid white" }}>
          {lang.label}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 8, paddingLeft: 2, paddingRight: 2 }}>
        <div style={{ fontSize: small ? 20 : 24, fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{card.name}</div>
        <div style={{ fontSize: small ? 15 : 18, fontWeight: 700, color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{`#${card.number} · ${card.setName}`}</div>
      </div>
    </div>
  );
}
