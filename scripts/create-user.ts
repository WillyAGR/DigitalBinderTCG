// Crea una cuenta, o le cambia la contraseña a una que ya existe.
// Uso (en PowerShell):  npm run user:create -- usuario "Nombre"
// La contraseña se pide aparte y no se muestra mientras la escribes. Con --generar se crea una al azar y se imprime.
// Para la base de producción, pon antes su DATABASE_URL:  $env:DATABASE_URL="postgres://..."; npm run user:create -- leo "Leo"
import "dotenv/config";
import { randomInt } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) return reject(new Error("Corre este comando en una terminal (PowerShell) para escribir la contraseña, o usa --generar."));
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false); stdin.pause(); stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(value);
        }
        if (c === "\u0003") { process.stdout.write("\n"); process.exit(1); } // Ctrl+C
        if (c === "\u0008" || c === "\u007f") { if (value) { value = value.slice(0, -1); process.stdout.write("\b \b"); } continue; }
        value += c;
        process.stdout.write("*");
      }
    };
    stdin.on("data", onData);
  });
}

/** Contraseña al azar fácil de dictar: 3 bloques de 4 (sin 0/O, 1/l/I). Unos 62 bits. */
export function generatePassword(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const block = () => Array.from({ length: 4 }, () => abc[randomInt(abc.length)]).join("");
  return `${block()}-${block()}-${block()}`;
}

async function main() {
  const args = process.argv.slice(2);
  const generar = args.includes("--generar");
  const [rawUser, rawName] = args.filter((a) => a !== "--generar");
  const username = (rawUser ?? "").trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    console.error('Uso: npm run user:create -- usuario "Nombre" [--generar]   (usuario: 3 a 30 letras, números, punto o guion)');
    process.exit(1);
  }
  const name = (rawName ?? username).trim();

  let password: string;
  if (generar) {
    password = generatePassword();
  } else {
    password = await askHidden("Contraseña (mínimo 10 caracteres): ");
    if (password.length < 10) { console.error("Muy corta: usa al menos 10 caracteres."); process.exit(1); }
    if ((await askHidden("Repítela: ")) !== password) { console.error("No coinciden."); process.exit(1); }
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  const passwordHash = await hash(password);
  const existed = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  const user = await prisma.user.upsert({ where: { username }, create: { username, name, passwordHash }, update: { passwordHash, name } });
  // Cambiar la contraseña cierra las sesiones abiertas de esa cuenta.
  await prisma.session.deleteMany({ where: { userId: user.id } });
  console.log(`${existed ? "Contraseña cambiada" : "Cuenta creada"}: ${username} (${name})${generar ? `  ·  contraseña: ${password}` : ""}`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
