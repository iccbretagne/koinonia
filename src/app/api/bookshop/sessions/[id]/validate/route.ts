import { errorResponse, successResponse } from "@/lib/api-utils";
import { sessionChurchId, validateSession } from "@/modules/bookshop";
import { forObject, limit, userOf } from "../../../_shared";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const access = await forObject(await sessionChurchId(id), "manage", "Session introuvable");
    await limit(request, access);
    return successResponse(await validateSession(access.churchId, id, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
