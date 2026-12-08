import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Digital TCG Binder", template: "%s · TCG Binder" },
  description: "Tu colección de cartas Pokémon, tus listas y tus decks.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="bg-slate-100 text-slate-900 antialiased min-h-screen flex flex-col">{children}</body>
    </html>
  );
}
