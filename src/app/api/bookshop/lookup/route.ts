import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { requireRateLimit } from "@/lib/rate-limit";
import { lookupBook, parseIsbn } from "@/modules/bookshop";
import { current } from "../_shared";

export async function GET(request: Request) {
  try {
    const { churchId, session } = await current("manage");
    requireRateLimit(request, { prefix: `bookshop-lookup:${session.user.id}`, windowMs: 60_000, max: 20 });
    const sp = new URL(request.url).searchParams;
    const q = (sp.get("q") ?? "").trim().slice(0, 200);
    if (!q) throw new ApiError(400, "ISBN ou titre requis");
    const suggestions = await lookupBook(churchId, { q, publisher: sp.get("publisher") });
    return successResponse({ isbn: parseIsbn(q), suggestions });
  } catch (error) {
    return errorResponse(error);
  }
}
