import { getCurrentUser } from "@/lib/auth";
import { wantedFromDeck } from "@/lib/wanted";
import { wantedImageResponse } from "@/lib/wanted-image";

// Imagen "Ando buscando" de un deck: las cartas del deck que no tienes en tu colección (ver src/lib/wanted-image.tsx).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Inicia sesión.", { status: 401 });
  const deck = await wantedFromDeck(user.id, (await params).id);
  if (!deck) return new Response("Ese deck no existe.", { status: 404 });
  return wantedImageResponse(req, user, deck);
}
