import { auth } from "@/lib/auth";
import { storefrontChurch } from "@/modules/bookshop";
import { getBookshopAccess } from "@/modules/bookshop/auth";

/**
 * Aperçu de la vitrine (spec 097, lot 2) : un responsable de la librairie (`manage`) la voit
 * même coupée ou en mode reprise, sans pouvoir y réserver. Tout autre visiteur reçoit la même
 * « page non disponible » qu'avant : l'aperçu ne révèle rien au public.
 */
export async function canPreviewStorefront(slug: string): Promise<boolean> {
  const session = await auth();
  if (!session?.user?.id) return false;
  const church = await storefrontChurch(slug, true);
  if (!church) return false;
  return (await getBookshopAccess(session, church.id)).manage;
}
