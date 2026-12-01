import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { findExportablePhoto, getObjectSize, getSignedOriginalUrl, reserveExportItem } from "@/modules/media";
import { authorizeExportTicket } from "../_ticket";
import { exportSignSchema } from "./contract";

const UNAVAILABLE = "Photo indisponible";

/** POST — réserve l'élément de la photo (quota distinct) et rend une adresse GET signée de 5 min. */
export async function POST(request: Request) {
  try {
    const { ticket, body } = await authorizeExportTicket(request, exportSignSchema);

    const photo = await findExportablePhoto(ticket.mediaEventId, body.photoId);
    if (!photo || !photo.originalKey) throw new ApiError(404, UNAVAILABLE);

    const size = await getObjectSize(photo.originalKey);
    if (size === null) throw new ApiError(404, UNAVAILABLE);

    const reserved = await reserveExportItem(ticket, photo);
    if (reserved.status === "EXHAUSTED") throw new ApiError(403, "Ticket épuisé");

    const url = await getSignedOriginalUrl(photo.originalKey);
    return successResponse({ url, size, filename: reserved.item.filename });
  } catch (error) {
    return errorResponse(error);
  }
}
