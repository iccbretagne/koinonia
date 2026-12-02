import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import {
  validatePhotoFile,
  getExtensionFromMimeType,
  getSignedPutUrl,
  reserveImportItem,
  importQuarantineKey,
} from "@/modules/media";
import { authorizeImportTicket } from "../_ticket";
import { importSignSchema } from "./contract";

/** POST — réserve un élément du ticket et rend une adresse de dépôt signée vers la quarantaine. */
export async function POST(request: Request) {
  try {
    const { ticket, body } = await authorizeImportTicket(request, importSignSchema);
    validatePhotoFile(body.filename, body.mimeType, body.size);
    const ext = getExtensionFromMimeType(body.mimeType);

    const reserved = await reserveImportItem(ticket, {
      filename: body.filename,
      mimeType: body.mimeType,
      ext,
      contentHash: body.sha256,
    });
    if (reserved.status === "DUPLICATE") return successResponse({ status: "DUPLICATE" });
    if (reserved.status === "EXHAUSTED") throw new ApiError(403, "Ticket épuisé");

    const key = importQuarantineKey(ticket.mediaEventId, reserved.item.id, ext);
    const url = await getSignedPutUrl(key, body.mimeType);
    return successResponse({
      status: "UPLOAD",
      itemId: reserved.item.id,
      url,
      headers: { "Content-Type": body.mimeType },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
