"use client";
import { useState } from "react";
import { Spinner, btnPrimary, btnSecondary } from "./ui";

/**
 * Vista previa de la imagen, con dos botones:
 * - Compartir: en el celular abre el menú del teléfono (WhatsApp, "Guardar imagen"…). Donde no se puede, la descarga.
 * - Descargar: un enlace normal; el servidor la manda como archivo (?descargar=1), así funciona en cualquier navegador.
 */
export default function ShareImage({ src, fileName, title }: { src: string; fileName: string; title: string }) {
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const downloadUrl = `${src}?descargar=1`;

  const download = () => {
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const share = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(src, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const file = new File([await res.blob()], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title });
      else download();
    } catch (e) {
      // Cerrar el menú de compartir sin elegir nada no es un error; si compartir falla por otra cosa, se descarga.
      if (e instanceof DOMException && e.name === "AbortError") return;
      if (e instanceof DOMException && e.name === "NotAllowedError") download();
      else setError("No se pudo preparar la imagen. Intenta de nuevo o usa Descargar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={share} disabled={busy || !loaded} className={btnPrimary}>
          {busy && <Spinner />}Compartir
        </button>
        <a href={downloadUrl} download={fileName} aria-disabled={!loaded} className={`${btnSecondary} ${loaded ? "" : "pointer-events-none opacity-50"}`}>
          Descargar
        </a>
        {error && <p role="alert" className="self-center text-sm text-rose-700">{error}</p>}
      </div>
      <p className="text-xs text-slate-500 -mt-2">En el celular también puedes dejar el dedo sobre la imagen y elegir “Guardar imagen”.</p>
      <div className="relative max-w-xl rounded-xl overflow-hidden shadow-lg bg-ink min-h-64">
        {!loaded && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/80 text-sm">
            <Spinner className="size-8" />
            Armando la imagen…
          </div>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen generada por la app */}
        <img src={src} alt={title} onLoad={() => setLoaded(true)} onError={() => setError("No se pudo generar la imagen.")} className="w-full h-auto" />
      </div>
    </div>
  );
}
