import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { computeAccountingStats, type Period } from "@/modules/accounting";
import { requireAccountingAccess } from "@/modules/accounting/auth";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const churchId = searchParams.get("churchId");
    const period = (searchParams.get("period") ?? "year") as Period;

    if (!churchId) throw new ApiError(400, "churchId requis");
    if (!["month", "quarter", "year"].includes(period)) throw new ApiError(400, "period invalide");

    await requireAccountingAccess("accounting:stats", churchId);

    return successResponse(await computeAccountingStats(churchId, period));
  } catch (error) {
    return errorResponse(error);
  }
}
