/**
 * POST /api/media/files/upload/sign
 * Demande une URL pré-signée pour uploader directement un fichier média vers S3.
 * Pour les fichiers VISUAL et VIDEO (pas les photos — celles-ci passent par /api/media-events/[id]/photos).
 */
import { prisma } from "@/lib/prisma";
import { requireMediaUploadAccess, resolveChurchId } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-utils";
import { requireRateLimit, RATE_LIMIT_MUTATION } from "@/lib/rate-limit";
import { getFileOriginalKey, getSignedPutUrl, validateMediaFile } from "@/modules/media";
import { schema } from "./contract";

const PRESIGNED_EXPIRY = 3600; // 1h

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const data = schema.parse(body);

    validateMediaFile(data.contentType, data.size);

    // Resolve church from target
    const churchId = data.mediaEventId
      ? await resolveChurchId("mediaEvent", data.mediaEventId)
      : await resolveChurchId("mediaProject", data.mediaProjectId!);

    const session = await requireMediaUploadAccess(churchId, data.mediaEventId ? "PHOTOS" : "VISUELS");
    requireRateLimit(request, { prefix: `media:upload:${session.user.id}`, ...RATE_LIMIT_MUTATION });

    const ext = data.filename.split(".").pop()?.toLowerCase() ?? "bin";

    // Pre-create the MediaFile record to get its id (for S3 key)
    const container = data.mediaEventId ? "media-events" : "media-projects";
    const containerId = data.mediaEventId ?? data.mediaProjectId!;

    const file = await prisma.mediaFile.create({
      data: {
        type: data.type,
        status: "DRAFT",
        filename: data.filename,
        mimeType: data.contentType,
        size: data.size,
        ...(data.mediaEventId && { mediaEventId: data.mediaEventId }),
        ...(data.mediaProjectId && { mediaProjectId: data.mediaProjectId }),
      },
    });

    const originalKey = getFileOriginalKey(container, containerId, file.id, 1, ext);

    // Type signé : le dépôt ne peut pas en annoncer un autre.
    const url = await getSignedPutUrl(originalKey, data.contentType, PRESIGNED_EXPIRY);

    return successResponse({ fileId: file.id, uploadUrl: url, key: originalKey, expiresIn: PRESIGNED_EXPIRY }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
