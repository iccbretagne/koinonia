import { ApiError, errorResponse } from "@/lib/api-utils";
import { publicCover } from "@/modules/bookshop";
import { canPreviewStorefront } from "@/app/librairie/[churchSlug]/_preview";

type Ctx = { params: Promise<{ churchSlug: string; bookId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { churchSlug, bookId } = await params;
    let buffer = await publicCover(churchSlug, bookId);
    // Aperçu d'un responsable (vitrine coupée ou en reprise) : jamais mis en cache partagé.
    const preview = !buffer && (await canPreviewStorefront(churchSlug));
    if (preview) buffer = await publicCover(churchSlug, bookId, true);
    if (!buffer) throw new ApiError(404, "Pas de couverture");
    return new Response(new Uint8Array(buffer), {
      headers: { "Content-Type": "image/webp", "Cache-Control": preview ? "private, no-store" : "public, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
