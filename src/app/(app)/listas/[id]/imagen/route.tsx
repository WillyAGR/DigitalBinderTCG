import { getCurrentUser } from "@/lib/auth";
import { wantedFromList } from "@/lib/wanted";
import { wantedImageResponse } from "@/lib/wanted-image";

// Imagen "Ando buscando" de una lista (ver src/lib/wanted-image.tsx).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Inicia sesión.", { status: 401 });
  const list = await wantedFromList(user.id, (await params).id);
  if (!list) return new Response("Esa lista no existe.", { status: 404 });
  return wantedImageResponse(req, user, list);
}
