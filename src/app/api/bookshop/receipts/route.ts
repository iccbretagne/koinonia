import { errorResponse, successResponse } from "@/lib/api-utils";
import { createReceipt, listReceipts } from "@/modules/bookshop";
import { receiptInputSchema } from "@/modules/bookshop/schemas";
import { actorOf, current, limit, STOCK_WRITE } from "../_shared";

export async function GET(request: Request) {
  try {
    const { churchId } = await current("view");
    const bookId = new URL(request.url).searchParams.get("bookId") ?? undefined;
    return successResponse({ receipts: await listReceipts(churchId, { bookId }) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current(STOCK_WRITE);
    await limit(request, access);
    const input = receiptInputSchema.parse(await request.json());
    return successResponse(await createReceipt(access.churchId, input, actorOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
