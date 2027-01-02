import { errorResponse, successResponse } from "@/lib/api-utils";
import { requireChurchPermission } from "@/lib/auth";
import { listEligiblePeople } from "@/modules/finance-delegation";
import { overviewQuerySchema } from "@/modules/finance-delegation/schemas";

export async function GET(request: Request) {
  try {
    const { churchId } = overviewQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    await requireChurchPermission("church:settings", churchId);
    return successResponse(await listEligiblePeople(churchId));
  } catch (error) {
    return errorResponse(error);
  }
}
