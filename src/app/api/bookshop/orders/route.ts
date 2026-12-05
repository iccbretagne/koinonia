import { errorResponse, successResponse } from "@/lib/api-utils";
import { createOrder, listClientOrders } from "@/modules/bookshop";
import { orderInputSchema } from "@/modules/bookshop/schemas";
import { current, limit, userOf } from "../_shared";

export async function GET() {
  try {
    const access = await current("order");
    return successResponse(await listClientOrders(access.churchId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current("order");
    await limit(request, access);
    const input = orderInputSchema.parse(await request.json());
    return successResponse(await createOrder(access.churchId, input, userOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
