import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Digital TCG Binder", template: "%s · TCG Binder" },
  description: "Tu colección de cartas Pokémon, tus listas y tus decks.",
  // Nombre bajo el ícono en el iPhone y pantalla completa al abrirla desde la pantalla de inicio.
  appleWebApp: { capable: true, title: "TCG Binder", statusBarStyle: "black" },
};

// Color de la barra del navegador en el celular (el mismo del encabezado).
export const viewport: Viewport = { themeColor: "#1a1433" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="bg-slate-100 text-slate-900 antialiased min-h-screen flex flex-col">{children}</body>
    </html>
  );
}
