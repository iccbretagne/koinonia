import { ApiError, errorResponse } from "@/lib/api-utils";
import { publicCover } from "@/modules/bookshop";

type Ctx = { params: Promise<{ churchSlug: string; bookId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { churchSlug, bookId } = await params;
    const buffer = await publicCover(churchSlug, bookId);
    if (!buffer) throw new ApiError(404, "Pas de couverture");
    return new Response(new Uint8Array(buffer), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
