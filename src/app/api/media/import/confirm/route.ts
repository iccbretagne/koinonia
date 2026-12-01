import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import {
  deleteMediaFile,
  findTicketItem,
  completeImportItem,
  importQuarantineKey,
  mediaEventHasPhoto,
  storeEventPhoto,
} from "@/modules/media";
import { authorizeImportTicket } from "../_ticket";
import { importConfirmSchema } from "./contract";

/** POST — contrôle et traite la photo déposée, créée validée au nom de l'auteur du ticket. */
export async function POST(request: Request) {
  try {
    const { ticket, body } = await authorizeImportTicket(request, importConfirmSchema);

    const item = await findTicketItem(ticket.id, body.itemId);
    if (!item) throw new ApiError(404, "Élément d'import introuvable");
    if (item.status === "PROCESSED" || item.status === "DUPLICATE") {
      return successResponse({ status: "DUPLICATE" });
    }
    if (item.status === "REJECTED") return successResponse({ status: "REJECTED", reason: item.reason });

    const quarantineKey = importQuarantineKey(ticket.mediaEventId, item.id, item.ext);
    if (await mediaEventHasPhoto(ticket.mediaEventId, item.contentHash)) {
      await completeImportItem(item.id, { duplicate: true });
      await deleteMediaFile(quarantineKey).catch(() => {});
      return successResponse({ status: "DUPLICATE" });
    }

    const result = await storeEventPhoto({
      mediaEventId: ticket.mediaEventId,
      quarantineKey,
      filename: item.filename,
      declaredMimeType: item.mimeType,
      expectedHash: item.contentHash,
      approve: { by: ticket.createdById },
    });
    if ("rejected" in result) {
      await completeImportItem(item.id, { rejected: result.rejected });
      return successResponse({ status: "REJECTED", reason: result.rejected });
    }
    await completeImportItem(item.id, { photoId: result.photo.id });
    return successResponse({ status: "PROCESSED", photoId: result.photo.id });
  } catch (error) {
    return errorResponse(error);
  }
}
