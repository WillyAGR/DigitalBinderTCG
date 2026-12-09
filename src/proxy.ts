import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session-cookie";

// Primer filtro, barato: sin cookie de sesión, la app manda al login.
// La comprobación real (sesión válida en la base) se hace en el layout, en cada página y en cada acción.
export function proxy(request: NextRequest) {
  if (!request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/coleccion/:path*", "/carta/:path*", "/agregar/:path*", "/decks/:path*", "/listas/:path*", "/tags/:path*", "/cuenta/:path*", "/importar/:path*"],
};
