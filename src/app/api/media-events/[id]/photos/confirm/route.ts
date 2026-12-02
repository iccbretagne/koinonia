import { requireMediaUploadAccess, resolveChurchId } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import {
  validatePhotoFile,
  getExtensionFromMimeType,
  getQuarantineKey,
  storeEventPhoto,
} from "@/modules/media";
import { confirmSchema } from "./contract";

/** POST — confirme l'upload S3, contrôle le contenu, traite l'image et crée l'entrée DB. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const churchId = await resolveChurchId("mediaEvent", id);
    await requireMediaUploadAccess(churchId, "PHOTOS");

    const body = confirmSchema.parse(await request.json());
    validatePhotoFile(body.filename, body.mimeType, body.size);

    const ext = getExtensionFromMimeType(body.mimeType);
    const quarantineKey = getQuarantineKey(id, body.quarantineId, ext);

    const result = await storeEventPhoto({
      mediaEventId: id,
      quarantineKey,
      filename: body.filename,
      declaredMimeType: body.mimeType,
    });
    if ("rejected" in result) throw new ApiError(400, result.rejected);

    return successResponse({ id: result.photo.id, filename: result.photo.filename }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
