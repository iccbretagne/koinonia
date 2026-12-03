import { errorResponse, successResponse } from "@/lib/api-utils";
import { refundSale, saleChurchId } from "@/modules/bookshop";
import { refundInputSchema } from "@/modules/bookshop/schemas";
import { actorOf, forObject, limit, STOCK_WRITE } from "../../../_shared";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const access = await forObject(await saleChurchId(id), STOCK_WRITE, "Vente introuvable");
    await limit(request, access);
    const input = refundInputSchema.parse(await request.json());
    return successResponse(await refundSale(access.churchId, id, input, actorOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
