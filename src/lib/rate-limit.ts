import "server-only";
import { prisma } from "@/lib/db";

// Límite de intentos guardado en la base (tabla RateLimit): vale para todas las instancias del servidor en Vercel
// y sobrevive a los reinicios. Un contador por clave que se reinicia al vencer su ventana.

/** true si todavía se permite; cuenta el intento. */
export async function hit(key: string, max: number, windowMs: number): Promise<boolean> {
  const now = new Date();
  const fresh = new Date(now.getTime() + windowMs);
  const row = await prisma.rateLimit.upsert({
    where: { key },
    create: { key, count: 1, resetAt: fresh },
    update: { count: { increment: 1 } },
    select: { count: true, resetAt: true },
  });
  if (row.resetAt < now) {
    // La ventana anterior ya venció: este es el primer intento de una nueva.
    await prisma.rateLimit.update({ where: { key }, data: { count: 1, resetAt: fresh } });
    return true;
  }
  return row.count <= max;
}

/** Borra el contador (p. ej. al entrar bien). */
export async function reset(key: string) {
  await prisma.rateLimit.deleteMany({ where: { key } });
}

/** Limpieza: contadores vencidos hace más de un día y sesiones vencidas. Barato; se llama al iniciar sesión. */
export async function cleanupExpired() {
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  await Promise.all([
    prisma.rateLimit.deleteMany({ where: { resetAt: { lt: dayAgo } } }),
    prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
  ]);
}
