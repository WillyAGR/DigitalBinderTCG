"use client";
import { startTransition, useOptimistic, useSyncExternalStore } from "react";
import { COLOR_MODES, type ColorMode } from "@/lib/themes";
import { Segmented } from "./ui";

/** Pone el modo en <html> (los colores salen de light-dark() en globals.css) y lo guarda en la cuenta. */
function useColorMode(current: ColorMode, action: (fd: FormData) => Promise<void>) {
  const [mode, setMode] = useOptimistic(current);
  const choose = (m: ColorMode) => {
    document.documentElement.setAttribute("data-mode", m); // se ve ya, sin esperar al servidor
    const fd = new FormData();
    fd.set("colorMode", m);
    startTransition(async () => {
      setMode(m);
      await action(fd);
    });
  };
  return [mode, choose] as const;
}

// Si el sistema está en oscuro (para saber qué se ve cuando el modo es "automático").
const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");
const subscribe = (cb: () => void) => {
  const q = darkQuery();
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
};
const useSystemDark = () => useSyncExternalStore(subscribe, () => darkQuery().matches, () => false);

/** Botón del encabezado: cambia entre claro y oscuro (deja de seguir al sistema). */
export function ColorModeToggle({ current, action }: { current: ColorMode; action: (fd: FormData) => Promise<void> }) {
  const [mode, choose] = useColorMode(current, action);
  const systemDark = useSystemDark();
  const dark = mode === "dark" || (mode === "auto" && systemDark);
  return (
    <button
      type="button" onClick={() => choose(dark ? "light" : "dark")}
      aria-label={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"} title={dark ? "Modo claro" : "Modo oscuro"}
      className="shrink-0 size-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
    >
      {dark ? (
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}

/** En "Mi cuenta": automático, claro u oscuro. */
export function ColorModePicker({ current, action }: { current: ColorMode; action: (fd: FormData) => Promise<void> }) {
  const [mode, choose] = useColorMode(current, action);
  return <Segmented name="colorMode" label="Modo claro u oscuro" value={mode} onChange={choose} options={COLOR_MODES} />;
}
