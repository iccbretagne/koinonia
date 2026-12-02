import { errorResponse, successResponse } from "@/lib/api-utils";
import { listIncomingOrders } from "@/modules/bookshop";
import { current } from "../../_shared";

export async function GET() {
  try {
    const access = await current("manage");
    return successResponse(await listIncomingOrders(access.churchId));
  } catch (error) {
    return errorResponse(error);
  }
}
