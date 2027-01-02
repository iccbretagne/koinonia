import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { computeAccountingStats } from "@/modules/accounting";
import { requireAccountingAccess } from "@/modules/accounting/auth";
import { periodSelectionError, selectionFromParams } from "@/modules/accounting/schemas";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const churchId = searchParams.get("churchId");
    if (!churchId) throw new ApiError(400, "churchId requis");

    const selection = selectionFromParams((key) => searchParams.get(key));
    const invalid = periodSelectionError(selection);
    if (invalid) throw new ApiError(400, invalid);

    await requireAccountingAccess("accounting:stats", churchId);

    return successResponse(await computeAccountingStats(churchId, selection));
  } catch (error) {
    return errorResponse(error);
  }
}
