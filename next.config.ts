import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

// Política de contenido: de dónde puede cargar cosas la página. Las imágenes de las cartas vienen de TCGdex;
// todo lo demás es de la propia app. Next mete scripts en línea para arrancar, por eso 'unsafe-inline' en scripts.
// En desarrollo no se aplica (el modo dev de Next necesita eval y websockets).
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://assets.tcgdex.net",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" }, // nadie puede meter la app en un iframe (clickjacking)
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isProd
    ? [
        { key: "Content-Security-Policy", value: csp },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }, // siempre por HTTPS
      ]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // La portada es la colección (si no hay sesión, src/proxy.ts manda al login).
  async redirects() {
    return [{ source: "/", destination: "/coleccion", permanent: false }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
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
