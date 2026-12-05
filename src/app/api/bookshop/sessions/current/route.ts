import { errorResponse, successResponse } from "@/lib/api-utils";
import { currentSession } from "@/modules/bookshop";
import { current } from "../../_shared";

export async function GET() {
  try {
    const { churchId } = await current("view");
    return successResponse({ session: await currentSession(churchId) });
  } catch (error) {
    return errorResponse(error);
  }
}
