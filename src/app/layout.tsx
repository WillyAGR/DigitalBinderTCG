import type { Metadata, Viewport } from "next";
import { getCurrentUser } from "@/lib/auth";
import { colorModeOf, themeOf } from "@/lib/themes";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Digital TCG Binder", template: "%s · TCG Binder" },
  description: "Tu colección de cartas Pokémon, tus listas y tus decks.",
  // Nombre bajo el ícono en el iPhone y pantalla completa al abrirla desde la pantalla de inicio.
  appleWebApp: { capable: true, title: "TCG Binder", statusBarStyle: "black" },
};

// Color de la barra del navegador en el celular: el del encabezado del tema del usuario.
export async function generateViewport(): Promise<Viewport> {
  const user = await getCurrentUser();
  return { themeColor: themeOf(user?.theme).ink };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // El tema va en <html> para que también pinte el fondo de la página (ver los [data-theme] de globals.css).
  const user = await getCurrentUser();
  return (
    <html lang="es" data-theme={themeOf(user?.theme).id} data-mode={colorModeOf(user?.colorMode)}>
      <body className="bg-page text-slate-900 antialiased min-h-screen flex flex-col">{children}</body>
    </html>
  );
}
