import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { searchConvertCandidates } from "@/modules/integration";
import { canIntakeConvert } from "../_access";
import { searchQuerySchema } from "./contract";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const { churchId, q } = searchQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    if (!(await canIntakeConvert(session, churchId))) throw new ApiError(404, "Introuvable");
    return successResponse(await searchConvertCandidates(churchId, q));
  } catch (error) {
    return errorResponse(error);
  }
}
