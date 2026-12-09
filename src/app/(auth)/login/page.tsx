import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, registrationOpen } from "@/lib/auth";
import { LoginForm } from "../forms";

export const metadata = { title: "Iniciar sesión" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/coleccion");
  return (
    <>
      <div className="rounded-lg bg-surface p-6 shadow-lg">
        <h1 className="text-xl font-bold mb-1">Iniciar sesión</h1>
        <p className="text-sm text-slate-500 mb-6">Entra con tu usuario y contraseña.</p>
        <LoginForm />
      </div>
      {registrationOpen() && (
        <p className="text-sm text-white/80 mt-4 text-center">
          ¿No tienes cuenta? <Link href="/registro" className="text-gold hover:underline">Crea una</Link>
        </p>
      )}
    </>
  );
}
