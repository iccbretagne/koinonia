import { errorResponse, successResponse } from "@/lib/api-utils";
import { pendingBaskets, sendBasket } from "@/modules/bookshop";
import { basketInputSchema } from "@/modules/bookshop/schemas";
import { current, limit, userOf } from "../_shared";

export async function GET() {
  try {
    const access = await current("sell");
    return successResponse(await pendingBaskets(access.churchId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current("sell");
    await limit(request, access);
    const input = basketInputSchema.parse(await request.json());
    return successResponse(await sendBasket(access.churchId, input, userOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
