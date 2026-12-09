import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser, registrationOpen } from "@/lib/auth";
import { RegisterForm } from "../forms";

export const metadata = { title: "Crear cuenta" };

export default async function RegisterPage() {
  // Registro cerrado: la página no existe (las cuentas se crean con npm run user:create).
  if (!registrationOpen()) notFound();
  if (await getCurrentUser()) redirect("/coleccion");
  return (
    <>
      <div className="rounded-lg bg-surface p-6 shadow-lg">
        <h1 className="text-xl font-bold mb-1">Crear cuenta</h1>
        <p className="text-sm text-slate-500 mb-6">Tu colección queda guardada en tu cuenta.</p>
        <RegisterForm />
      </div>
      <p className="text-sm text-white/80 mt-4 text-center">
        ¿Ya tienes cuenta? <Link href="/login" className="text-gold hover:underline">Inicia sesión</Link>
      </p>
    </>
  );
}
