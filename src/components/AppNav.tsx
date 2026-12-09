"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["Colección", "/coleccion"],
  ["Agregar cartas", "/agregar"],
  ["Decks", "/decks"],
  ["Listas", "/listas"],
  ["Tags", "/tags"],
] as const;

export default function AppNav() {
  const path = usePathname();
  return (
    <nav className="bg-surface border-b border-slate-200">
      <div className="max-w-7xl mx-auto flex gap-6 px-4 text-sm font-semibold text-slate-600 overflow-x-auto">
        {LINKS.map(([label, href]) => {
          const on = path === href || path.startsWith(`${href}/`) || (href === "/coleccion" && path.startsWith("/carta/"));
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined}
              className={`py-3 border-b-2 whitespace-nowrap ${on ? "border-brand text-slate-950" : "border-transparent hover:border-brand/40 hover:text-slate-950"}`}>
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
