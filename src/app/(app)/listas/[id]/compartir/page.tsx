import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { wantedFromList } from "@/lib/wanted";
import WantedShare from "@/components/WantedShare";

export const metadata = { title: "Imagen para compartir" };

export default async function ListSharePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const list = await wantedFromList(user.id, (await params).id);
  if (!list) notFound();
  return <WantedShare wanted={list} />;
}
