"use client";
import { useActionState } from "react";
import Link from "next/link";
import { login, register, type LoginState, type RegisterState } from "./actions";

const input = "rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand";
const label = "flex flex-col gap-1 text-sm font-medium text-slate-700";
const button = "rounded-md bg-brand text-white font-semibold py-2.5 hover:bg-brand-dark disabled:opacity-50";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={label}>
        Usuario
        <input name="username" required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} defaultValue={state.username} className={input} />
      </label>
      <label className={label}>
        Contraseña
        <input name="password" type="password" required autoComplete="current-password" className={input} />
      </label>
      {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      <button disabled={pending} className={button}>{pending ? "Entrando…" : "Iniciar sesión"}</button>
    </form>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState<RegisterState, FormData>(register, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={label}>
        Nombre
        <input name="name" required minLength={2} maxLength={80} autoComplete="name" defaultValue={state.name} className={input} />
      </label>
      <label className={label}>
        Usuario
        <input name="username" required minLength={3} maxLength={30} pattern="[a-zA-Z0-9._\-]+" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} defaultValue={state.username} className={input} />
        <span className="text-xs font-normal text-slate-500">Con esto vas a entrar. Sin espacios, p. ej. william.</span>
      </label>
      <label className={label}>
        Contraseña
        <input name="password" type="password" required minLength={10} maxLength={200} autoComplete="new-password" className={input} />
        <span className="text-xs font-normal text-slate-500">Mínimo 10 caracteres. Una frase de varias palabras es fácil de recordar y difícil de adivinar.</span>
      </label>
      <label className={label}>
        Repite la contraseña
        <input name="confirm" type="password" required minLength={10} maxLength={200} autoComplete="new-password" className={input} />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-rose-700">
          {state.error}{" "}
          {state.error.startsWith("Ese usuario ya existe") && <Link href="/login" className="underline">Ir a iniciar sesión</Link>}
        </p>
      )}
      <button disabled={pending} className={button}>{pending ? "Creando cuenta…" : "Crear cuenta"}</button>
    </form>
  );
}
