import { errorResponse, successResponse } from "@/lib/api-utils";
import { treasuryOverview } from "@/modules/bookshop";
import { current } from "../_shared";

export async function GET() {
  try {
    const { churchId } = await current("treasury");
    return successResponse(await treasuryOverview(churchId));
  } catch (error) {
    return errorResponse(error);
  }
}
