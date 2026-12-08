"use client";
import { useActionState } from "react";

export type FormState = { ok?: string; error?: string };

/** Formulario con botón y mensaje de resultado, para cualquier Server Action que devuelva { ok } o { error }. */
export default function StateForm({ action, children, submit, pending: pendingLabel = "Guardando…", className = "", buttonClass = "" }: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  children: React.ReactNode;
  submit: string;
  pending?: string;
  className?: string;
  buttonClass?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <form action={formAction} className={className}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className={buttonClass || "rounded-md bg-brand text-white text-sm font-semibold px-4 py-2 hover:bg-brand-dark disabled:opacity-50"}>
          {pending ? pendingLabel : submit}
        </button>
        {!pending && state.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
        {!pending && state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      </div>
    </form>
  );
}
