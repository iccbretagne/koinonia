import { errorResponse, successResponse } from "@/lib/api-utils";
import { stockOverview } from "@/modules/bookshop";
import { boolParam, current } from "../_shared";

export async function GET(request: Request) {
  try {
    const { churchId } = await current("view");
    const sp = new URL(request.url).searchParams;
    return successResponse({ stock: await stockOverview(churchId, { q: sp.get("q") ?? undefined, low: boolParam(sp.get("low")) }) });
  } catch (error) {
    return errorResponse(error);
  }
}
