import { errorResponse, successResponse } from "@/lib/api-utils";
import { catalogSuggestions } from "@/modules/bookshop";
import { current } from "../_shared";

export async function GET() {
  try {
    const { churchId } = await current("view");
    return successResponse(await catalogSuggestions(churchId));
  } catch (error) {
    return errorResponse(error);
  }
}
