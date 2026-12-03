import { errorResponse, successResponse } from "@/lib/api-utils";
import { applyInventory } from "@/modules/bookshop";
import { inventoryInputSchema } from "@/modules/bookshop/schemas";
import { actorOf, current, limit, STOCK_WRITE } from "../_shared";

export async function POST(request: Request) {
  try {
    const access = await current(STOCK_WRITE);
    await limit(request, access);
    const input = inventoryInputSchema.parse(await request.json());
    return successResponse(await applyInventory(access.churchId, input, actorOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
