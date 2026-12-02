import { ApiError, errorResponse } from "@/lib/api-utils";
import { sharedCover } from "@/modules/bookshop";
import { current } from "../../../../_shared";

type Ctx = { params: Promise<{ supplierId: string; bookId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { supplierId, bookId } = await params;
    const access = await current("order");
    const buffer = await sharedCover(supplierId, access.churchId, bookId);
    if (!buffer) throw new ApiError(404, "Pas de couverture");
    return new Response(new Uint8Array(buffer), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
