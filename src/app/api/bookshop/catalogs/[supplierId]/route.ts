import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { sharedCatalog } from "@/modules/bookshop";
import { current } from "../../_shared";

type Ctx = { params: Promise<{ supplierId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { supplierId } = await params;
    const access = await current("order");
    const catalog = await sharedCatalog(supplierId, access.churchId);
    if (!catalog) throw new ApiError(404, "Catalogue introuvable");
    return successResponse(catalog);
  } catch (error) {
    return errorResponse(error);
  }
}
