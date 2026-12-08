import Link from "next/link";
import Logo from "@/components/Logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex-1 flex flex-col items-center px-4 py-12 bg-gradient-to-b from-ink to-ink-2">
      <Link href="/" className="flex items-center gap-3 mb-8 text-white">
        <Logo className="h-12 w-12" />
        <span className="leading-tight">
          <span className="block text-xl font-extrabold tracking-wide">DIGITAL TCG BINDER</span>
          <span className="block text-xs text-violet-200">Tu colección, tus listas y tus decks</span>
        </span>
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
