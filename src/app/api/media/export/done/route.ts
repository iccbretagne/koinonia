import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { markExportItem } from "@/modules/media";
import { authorizeExportTicket } from "../_ticket";
import { exportDoneSchema } from "./contract";

/** POST — enregistre le résultat rapporté par le script pour une photo de ce ticket. */
export async function POST(request: Request) {
  try {
    const { ticket, body } = await authorizeExportTicket(request, exportDoneSchema);
    const found = await markExportItem(ticket.id, body.photoId, { status: body.status, reason: body.reason });
    if (!found) throw new ApiError(404, "Photo non servie par ce ticket");
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
