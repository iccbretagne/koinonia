import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { listExportPhotos } from "@/modules/media";
import { authorizeExportTicket } from "../_ticket";
import { exportListSchema } from "./contract";

/** POST — page de photos validées de l'événement du ticket. */
export async function POST(request: Request) {
  try {
    const { ticket, body } = await authorizeExportTicket(request, exportListSchema);
    const page = await listExportPhotos(ticket.mediaEventId, body.cursor);
    if (!page) throw new ApiError(400, "Curseur invalide");
    return successResponse(page);
  } catch (error) {
    return errorResponse(error);
  }
}
