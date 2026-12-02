import { errorResponse, successResponse } from "@/lib/api-utils";
import { bookshopStats } from "@/modules/bookshop";
import { statsQuerySchema } from "@/modules/bookshop/schemas";
import { current } from "../_shared";

export async function GET(request: Request) {
  try {
    const { churchId } = await current("view");
    const q = statsQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    return successResponse(await bookshopStats(churchId, q));
  } catch (error) {
    return errorResponse(error);
  }
}
