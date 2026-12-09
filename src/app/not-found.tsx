import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-6xl font-bold text-brand-ink">404</p>
      <p className="text-slate-600">Esta página no existe.</p>
      <Link href="/coleccion" className="text-brand-ink hover:underline">Volver a mi colección</Link>
    </main>
  );
}
