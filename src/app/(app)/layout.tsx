import Link from "next/link";
import Form from "next/form";
import AppNav from "@/components/AppNav";
import Logo from "@/components/Logo";
import { requireUser } from "@/lib/auth";
import { ColorModeToggle } from "@/components/ColorMode";
import { colorModeOf } from "@/lib/themes";
import { setColorModeAction } from "./actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <header className="sticky top-0 z-40 shadow-sm">
        <div className="bg-ink text-white">
          <div className="max-w-7xl mx-auto flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 md:gap-6 px-4 py-2.5 sm:py-3">
            <Link href="/coleccion" className="shrink-0 flex items-center gap-2" aria-label="Digital TCG Binder, mi colección">
              <Logo />
              <span className="font-extrabold tracking-wide leading-tight text-sm sm:text-base">DIGITAL<br /><span className="text-gold">TCG BINDER</span></span>
            </Link>
            <Form action="/coleccion" className="order-last sm:order-none basis-full sm:basis-auto flex-1 flex min-w-0">
              <label htmlFor="buscar" className="sr-only">Buscar en mi colección</label>
              <input id="buscar" name="q" type="search" placeholder="Busca en tu colección, p. ej. Charizard"
                className="flex-1 min-w-0 rounded-l-lg bg-surface text-slate-900 placeholder:text-slate-400 px-4 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-gold" />
              <button className="rounded-r-lg bg-brand text-on-brand hover:bg-brand-dark px-4 text-sm font-semibold transition active:scale-[.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold">Buscar</button>
            </Form>
            <div className="ml-auto sm:ml-0 flex items-center gap-1 shrink-0">
              <ColorModeToggle current={colorModeOf(user.colorMode)} action={setColorModeAction} />
              <Link href="/cuenta" className="shrink-0 text-sm text-white/80 hover:text-white">
                <span className="hidden md:inline">Hola, </span>{user.name.split(" ")[0]}
              </Link>
            </div>
          </div>
        </div>
        <AppNav />
      </header>
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6">{children}</main>
    </>
  );
}
