import { errorResponse, successResponse } from "@/lib/api-utils";
import { sharedSuppliers } from "@/modules/bookshop";
import { current } from "../_shared";

export async function GET() {
  try {
    const access = await current("order");
    return successResponse(await sharedSuppliers(access.churchId));
  } catch (error) {
    return errorResponse(error);
  }
}
