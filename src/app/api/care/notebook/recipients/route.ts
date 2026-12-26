/** GET /api/care/notebook/recipients — Accompagnants à qui transmettre des notes (spec 105). */
import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { listNotebookRecipients, requireNotebookAccess } from "@/modules/care";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const churchId = new URL(request.url).searchParams.get("churchId");
    if (!churchId) throw new ApiError(400, "churchId requis");
    await requireNotebookAccess(session, churchId);
    return successResponse(await listNotebookRecipients(session, churchId));
  } catch (error) {
    return errorResponse(error);
  }
}
