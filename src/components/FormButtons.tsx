"use client";
import { useFormStatus } from "react-dom";
import { Spinner, btnDanger, btnSm } from "./ui";

/** Botón de enviar que se desactiva y muestra la ruedita mientras su formulario se guarda. */
export function SubmitButton({ children, pending: pendingLabel, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { pending?: string }) {
  const { pending } = useFormStatus();
  return (
    <button {...rest} disabled={pending || rest.disabled} aria-busy={pending} className={className}>
      {pending && <Spinner />}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}

/** Botón para borrar: pregunta antes de mandar el formulario. */
export function ConfirmButton({ children, confirm: question, small = true }: { children: React.ReactNode; confirm: string; small?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      onClick={(e) => { if (!window.confirm(question)) e.preventDefault(); }}
      className={`${btnDanger} ${small ? btnSm : ""}`}
    >
      {pending && <Spinner />}
      {children}
    </button>
  );
}

/** Botones − n + que mandan delta=-1 / delta=1 a una Server Action. `hidden` son los demás campos del formulario. */
export function Stepper({ action, hidden, value, label, max }: {
  action: (fd: FormData) => Promise<void>;
  hidden: Record<string, string>;
  value: number;
  label: string;
  max?: number;
}) {
  return (
    <form action={action} className="inline-flex items-center rounded-lg border border-slate-300 bg-surface shadow-xs">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <StepperInner value={value} label={label} max={max} />
    </form>
  );
}

function StepperInner({ value, label, max }: { value: number; label: string; max?: number }) {
  // Mientras se guarda, el número muestra a dónde va (así se siente inmediato) y los botones esperan.
  const { pending, data } = useFormStatus();
  const delta = pending ? Number(data?.get("delta") ?? 0) : 0;
  const shown = value + delta;
  const btn =
    "size-10 sm:size-8 text-lg sm:text-base flex items-center justify-center text-slate-700 transition " +
    "hover:bg-brand-soft hover:text-brand-ink active:scale-90 disabled:text-slate-300 disabled:hover:bg-transparent disabled:active:scale-100 " +
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";
  return (
    <>
      <button name="delta" value="-1" disabled={pending || shown <= 0} className={`${btn} rounded-l-lg`} aria-label={`Quitar una (${label})`}>−</button>
      <span className={`min-w-8 px-1 text-center text-sm font-semibold tabular-nums ${pending ? "text-slate-400" : ""}`} aria-live="polite">{shown}</span>
      <button name="delta" value="1" disabled={pending || (max !== undefined && shown >= max)} className={`${btn} rounded-r-lg`} aria-label={`Sumar una (${label})`}>+</button>
    </>
  );
}
