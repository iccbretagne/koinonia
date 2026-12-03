import { errorResponse, successResponse } from "@/lib/api-utils";
import { closeSession, sessionChurchId } from "@/modules/bookshop";
import { sessionCloseSchema } from "@/modules/bookshop/schemas";
import { forObject, limit, STOCK_WRITE, userOf } from "../../../_shared";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const access = await forObject(await sessionChurchId(id), STOCK_WRITE, "Session introuvable");
    await limit(request, access);
    const input = sessionCloseSchema.parse(await request.json());
    return successResponse(await closeSession(access.churchId, id, input, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
