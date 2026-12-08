import type { MetadataRoute } from "next";

// Lo que usa el celular al "Agregar a pantalla de inicio": nombre, íconos y colores de la app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Digital TCG Binder",
    short_name: "TCG Binder",
    description: "Tu colección de cartas Pokémon, tus listas y tus decks.",
    start_url: "/coleccion",
    display: "standalone",
    background_color: "#fdfefe",
    theme_color: "#1a1433",
    lang: "es",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
