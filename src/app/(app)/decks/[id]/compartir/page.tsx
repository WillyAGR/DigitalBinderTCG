import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { wantedFromDeck } from "@/lib/wanted";
import WantedShare from "@/components/WantedShare";

export const metadata = { title: "Imagen para compartir" };

export default async function DeckSharePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const deck = await wantedFromDeck(user.id, (await params).id);
  if (!deck) notFound();
  return <WantedShare wanted={deck} />;
}
