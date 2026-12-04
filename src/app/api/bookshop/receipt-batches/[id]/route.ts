import { errorResponse, successResponse } from "@/lib/api-utils";
import { receiptBatchChurchId, updateReceiptBatch } from "@/modules/bookshop";
import { receiptBatchUpdateSchema } from "@/modules/bookshop/schemas";
import { actorOf, forObject, limit, STOCK_WRITE } from "../../_shared";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const access = await forObject(await receiptBatchChurchId(id), STOCK_WRITE, "Lot introuvable");
    await limit(request, access);
    const input = receiptBatchUpdateSchema.parse(await request.json());
    return successResponse(await updateReceiptBatch(access.churchId, id, input, actorOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
