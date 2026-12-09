"use client";
import { useActionState } from "react";
import { Spinner, btnPrimary, btnSecondary } from "./ui";

export type FormState = { ok?: string; error?: string };

/** Formulario con botón y mensaje de resultado, para cualquier Server Action que devuelva { ok } o { error }. */
export default function StateForm({ action, children, submit, pending: pendingLabel = "Guardando…", className = "", variant = "primary" }: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  children: React.ReactNode;
  submit: string;
  pending?: string;
  className?: string;
  variant?: "primary" | "secondary";
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <form action={formAction} className={className}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} aria-busy={pending} className={variant === "primary" ? btnPrimary : btnSecondary}>
          {pending && <Spinner />}{pending ? pendingLabel : submit}
        </button>
        {!pending && state.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
        {!pending && state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      </div>
    </form>
  );
}
