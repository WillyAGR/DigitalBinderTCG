"use client";
import { useOptimistic, startTransition } from "react";
import { THEMES } from "@/lib/themes";

/** Pone el tema en <html> (los colores salen de los [data-theme] de globals.css). */
function applyTheme(id: string) {
  document.documentElement.setAttribute("data-theme", id);
}

/** Muestras de los temas: al tocar una, la app cambia de color en el momento y el tema se guarda en la cuenta. */
export default function ThemePicker({ current, action }: { current: string; action: (fd: FormData) => Promise<void> }) {
  const [selected, setSelected] = useOptimistic(current);

  const choose = (id: string) => {
    applyTheme(id); // se ve ya, sin esperar al servidor
    const fd = new FormData();
    fd.set("theme", id);
    startTransition(async () => {
      setSelected(id);
      await action(fd);
    });
  };

  return (
    <div role="radiogroup" aria-label="Tema de color" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {THEMES.map((t) => {
        const on = selected === t.id;
        return (
          <button
            key={t.id} type="button" role="radio" aria-checked={on} onClick={() => choose(t.id)}
            className={`group rounded-xl border-2 bg-surface p-2 text-left transition hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${on ? "border-brand shadow-md" : "border-slate-200"}`}
          >
            {/* Mini app: encabezado, una tarjeta y un botón con los colores del tema. */}
            <span className="block overflow-hidden rounded-lg border border-slate-200">
              <span className="flex items-center gap-1.5 px-2 h-5" style={{ background: t.ink }}>
                <span className="size-2 rounded-full" style={{ background: t.accent }} />
                <span className="h-1 w-8 rounded-full bg-white/60" />
              </span>
              <span className="flex items-end justify-between gap-2 px-2 py-2 bg-slate-50">
                <span className="flex flex-col gap-1">
                  <span className="h-1.5 w-10 rounded-full bg-slate-300" />
                  <span className="h-1.5 w-6 rounded-full bg-slate-200" />
                </span>
                <span className="h-3.5 w-8 rounded" style={{ background: t.brand }} />
              </span>
            </span>
            <span className="mt-2 flex items-center justify-between text-sm font-semibold">
              {t.name}
              {on && <span className="text-xs text-brand-ink">✓ Puesto</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
