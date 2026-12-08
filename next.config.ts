import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La portada es la colección (si no hay sesión, src/proxy.ts manda al login).
  async redirects() {
    return [{ source: "/", destination: "/coleccion", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
