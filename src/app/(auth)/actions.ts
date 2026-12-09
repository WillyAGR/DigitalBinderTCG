"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  MIN_PASSWORD, USERNAME_RE, createSession, destroySession, dummyVerify, hashPassword,
  normalizeUsername, registrationOpen, verifyPassword,
} from "@/lib/auth";
import { cleanupExpired, hit, reset } from "@/lib/rate-limit";
import { Prisma } from "@/generated/prisma/client";

const WINDOW = 15 * 60 * 1000; // 15 minutos

// IP del cliente. En Vercel, x-real-ip y x-forwarded-for los pone Vercel (reemplaza lo que mande el navegador),
// así que no se pueden falsificar para saltarse el límite por IP.
const clientIp = async () => {
  const h = await headers();
  return (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "local").trim().slice(0, 64);
};

// ---------- Iniciar sesión ----------

export type LoginState = { error?: string; username?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = normalizeUsername(formData.get("username"));
  const password = String(formData.get("password") ?? "").slice(0, 200);
  if (!username || !password) return { error: "Escribe tu usuario y contraseña.", username };

  // Máximo 5 intentos por usuario y 20 por IP cada 15 minutos.
  const ip = await clientIp();
  const [okUser, okIp] = await Promise.all([hit(`login:user:${username}`, 5, WINDOW), hit(`login:ip:${ip}`, 20, WINDOW)]);
  if (!okUser || !okIp) return { error: "Demasiados intentos. Espera 15 minutos e intenta de nuevo.", username };

  const user = await prisma.user.findUnique({ where: { username }, select: { id: true, passwordHash: true } });
  const valid = user ? await verifyPassword(user.passwordHash, password) : await dummyVerify(password);
  if (!user || !valid) return { error: "Usuario o contraseña incorrectos.", username };

  await reset(`login:user:${username}`);
  await cleanupExpired().catch(() => {});
  await createSession(user.id);
  redirect("/coleccion");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

// ---------- Crear cuenta (solo si REGISTRO_ABIERTO=true) ----------

export type RegisterState = { error?: string; name?: string; username?: string };

export async function register(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  if (!registrationOpen()) return { error: "El registro está cerrado. Pídele una cuenta a quien administra el Binder." };
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const username = normalizeUsername(formData.get("username"));
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const keep = { name, username };

  if (name.length < 2) return { error: "Escribe tu nombre.", ...keep };
  if (!USERNAME_RE.test(username)) return { error: "El usuario debe tener de 3 a 30 letras, números, punto o guion, sin espacios.", ...keep };
  if (password.length < MIN_PASSWORD) return { error: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`, ...keep };
  if (password.length > 200) return { error: "La contraseña es demasiado larga.", ...keep };
  if (password !== confirm) return { error: "Las contraseñas no coinciden.", ...keep };

  // Máximo 5 cuentas nuevas por IP cada hora, para frenar registros automáticos.
  if (!(await hit(`register:ip:${await clientIp()}`, 5, 60 * 60 * 1000))) return { error: "Demasiados registros desde esta conexión. Intenta más tarde.", ...keep };

  let userId: string;
  try {
    ({ id: userId } = await prisma.user.create({ data: { name, username, passwordHash: await hashPassword(password) }, select: { id: true } }));
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: "Ese usuario ya existe.", ...keep };
    throw e;
  }

  await createSession(userId);
  redirect("/coleccion");
}
