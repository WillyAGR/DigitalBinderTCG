// Logo del Binder (public/logo.png, sacado de Logo.png en la raíz del proyecto), en un recuadro blanco redondeado.
export default function Logo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- imagen fija y chica, no necesita next/image
    <img src="/logo.png" alt="" aria-hidden="true" className={`${className} rounded-lg bg-[#fdfefe] object-contain shadow-sm`} />
  );
}
