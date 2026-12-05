import { errorResponse, successResponse } from "@/lib/api-utils";
import { requireRateLimit } from "@/lib/rate-limit";
import { assertBookshopWritable, createSale, listSales } from "@/modules/bookshop";
import { saleInputSchema } from "@/modules/bookshop/schemas";
import { actorOf, current, STOCK_WRITE } from "../_shared";

export async function GET(request: Request) {
  try {
    const { churchId } = await current("view");
    const sessionId = new URL(request.url).searchParams.get("sessionId") ?? undefined;
    return successResponse({ sales: await listSales(churchId, { sessionId }) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current(STOCK_WRITE);
    // Une caisse enchaîne les ventes : plafond propre, plus large que les autres écritures.
    requireRateLimit(request, { prefix: `bookshop-sale:${access.session.user.id}`, windowMs: 60_000, max: 60 });
    await assertBookshopWritable(access.churchId);
    const input = saleInputSchema.parse(await request.json());
    return successResponse(await createSale(access.churchId, input, actorOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
