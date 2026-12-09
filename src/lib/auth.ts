import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE } from "@/lib/session-cookie";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 días

export type CurrentUser = { id: string; name: string; username: string; theme: string; colorMode: string };

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export const hashPassword = (password: string) => hash(password);
export const verifyPassword = (passwordHash: string, password: string) =>
  verify(passwordHash, password).catch(() => false);

// Hash de una contraseña cualquiera, para gastar el mismo tiempo cuando el correo no existe
// (así no se puede averiguar qué correos tienen cuenta midiendo la respuesta).
let dummyHash: Promise<string> | undefined;
export const dummyVerify = async (password: string) => {
  dummyHash ??= hash("contraseña-de-relleno");
  await verifyPassword(await dummyHash, password);
  return false;
};

/** Crea la sesión en la base y deja la cookie. Solo desde Server Actions o Route Handlers. */
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await prisma.session.create({ data: { id: sha256(token), userId, expiresAt } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** Cierra la sesión actual (borra la fila y la cookie). */
export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Usuario de la sesión actual, o null. Una sola consulta por petición gracias a cache(). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { id: sha256(token) },
    select: { expiresAt: true, user: { select: { id: true, name: true, username: true, theme: true, colorMode: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  return session.user;
});

/** Para páginas: sin sesión válida, al login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Para Server Actions: cada acción se autoriza por sí misma, sin confiar en la página. */
export async function requireUserAction(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Inicia sesión de nuevo");
  return user;
}

/** Usuario válido: 3 a 30 letras minúsculas, números, punto, guion o guion bajo. */
export const normalizeUsername = (v: unknown) => String(v ?? "").trim().toLowerCase().slice(0, 40);
export const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;
export const MIN_PASSWORD = 10;

/** El registro desde la web está apagado: solo se abre con REGISTRO_ABIERTO=true. Las cuentas se crean con `npm run user:create`. */
export const registrationOpen = () => process.env.REGISTRO_ABIERTO === "true";
