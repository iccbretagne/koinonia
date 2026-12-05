import { errorResponse, successResponse } from "@/lib/api-utils";
import { createReceiptBatch, listLooseReceipts, listReceiptBatches } from "@/modules/bookshop";
import { receiptBatchInputSchema } from "@/modules/bookshop/schemas";
import { actorOf, current, limit, STOCK_WRITE } from "../_shared";

export async function GET() {
  try {
    const { churchId } = await current("view");
    const [batches, loose] = await Promise.all([listReceiptBatches(churchId), listLooseReceipts(churchId)]);
    return successResponse({ batches, loose });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current(STOCK_WRITE);
    await limit(request, access);
    const input = receiptBatchInputSchema.parse(await request.json());
    return successResponse(await createReceiptBatch(access.churchId, input, actorOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
