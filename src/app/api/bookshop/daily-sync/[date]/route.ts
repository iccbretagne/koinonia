import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { saveDailySync } from "@/modules/bookshop";
import { dailySyncSchema } from "@/modules/bookshop/schemas";
import { current, limit, userOf } from "../../_shared";

export async function PUT(request: Request, { params }: { params: Promise<{ date: string }> }) {
  try {
    const { date } = await params;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiError(400, "Date invalide");
    const access = await current("treasury");
    await limit(request, access);
    const input = dailySyncSchema.parse(await request.json());
    await saveDailySync(access.churchId, date, input, userOf(access));
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
