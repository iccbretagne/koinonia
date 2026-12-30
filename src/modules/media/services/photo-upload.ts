import { createHash } from "node:crypto";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import type { MediaPhoto } from "@/generated/prisma/client";
import {
  getObjectSize,
  downloadFile,
  uploadFile,
  deleteMediaFile,
  getPhotoOriginalKey,
  getPhotoThumbnailKey,
} from "@/modules/storage";
import { processImage, getExtensionFromMimeType, MAX_PHOTO_SIZE } from "./image";

/** Formats réels acceptés (lus sur le contenu, pas sur l'extension). */
const REAL_PHOTO_FORMATS = new Set(["jpeg", "png", "webp"]);

export const REJECT_NOT_FOUND = "Fichier introuvable — re-uploadez la photo";
export const REJECT_TOO_LARGE = "Fichier trop lourd (max 50MB)";
export const REJECT_HASH_MISMATCH = "Le contenu reçu ne correspond pas au fichier annoncé";
export const REJECT_NOT_A_PHOTO = "Contenu non reconnu comme une photo JPEG, PNG ou WebP";

export interface StoreEventPhotoInput {
  mediaEventId: string;
  quarantineKey: string;
  filename: string;
  declaredMimeType: string;
  /** Import : refus si l'empreinte SHA-256 du contenu diffère. */
  expectedHash?: string;
  /** Import : photo créée `APPROVED` avec `validatedAt`/`validatedBy`. */
  approve?: { by: string; at?: Date };
}

export type StoreEventPhotoResult = { photo: MediaPhoto } | { rejected: string };

/**
 * Dépôt d'une photo d'événement depuis la quarantaine (spec 095) — seule règle, partagée par
 * l'écran (`photos/confirm`) et l'import par ticket : contrôle du contenu réel (taille, format,
 * empreinte), traitement d'image, création de la photo, nettoyage de la quarantaine dans tous
 * les cas.
 */
export async function storeEventPhoto(input: StoreEventPhotoInput): Promise<StoreEventPhotoResult> {
  try {
    // Taille réelle lue avant de charger l'objet : la taille annoncée à la signature n'engage pas.
    const size = await getObjectSize(input.quarantineKey);
    if (size === null) return { rejected: REJECT_NOT_FOUND };
    if (size > MAX_PHOTO_SIZE) return { rejected: REJECT_TOO_LARGE };

    let buffer: Buffer;
    try {
      buffer = await downloadFile(input.quarantineKey);
    } catch {
      return { rejected: REJECT_NOT_FOUND };
    }

    if (buffer.length > MAX_PHOTO_SIZE) return { rejected: REJECT_TOO_LARGE };

    const contentHash = createHash("sha256").update(buffer).digest("hex");
    if (input.expectedHash && input.expectedHash.toLowerCase() !== contentHash) {
      return { rejected: REJECT_HASH_MISMATCH };
    }

    let format: string | undefined;
    try {
      format = (await sharp(buffer).metadata()).format;
    } catch {
      format = undefined;
    }
    if (!format || !REAL_PHOTO_FORMATS.has(format)) return { rejected: REJECT_NOT_A_PHOTO };

    let processed: Awaited<ReturnType<typeof processImage>>;
    try {
      processed = await processImage(buffer);
    } catch {
      return { rejected: REJECT_NOT_A_PHOTO };
    }

    const approvedAt = input.approve ? (input.approve.at ?? new Date()) : null;
    const photo = await prisma.mediaPhoto.create({
      data: {
        filename: input.filename.normalize("NFC"),
        mimeType: input.declaredMimeType,
        size: buffer.length,
        width: processed.metadata.width,
        height: processed.metadata.height,
        mediaEventId: input.mediaEventId,
        originalKey: "",
        thumbnailKey: "",
        contentHash,
        status: input.approve ? "APPROVED" : "PENDING",
        validatedAt: approvedAt,
        validatedBy: input.approve?.by ?? null,
      },
    });

    const ext = getExtensionFromMimeType(input.declaredMimeType);
    const originalKey = getPhotoOriginalKey(input.mediaEventId, photo.id, ext);
    const thumbnailKey = getPhotoThumbnailKey(input.mediaEventId, photo.id);

    await Promise.all([
      uploadFile(originalKey, processed.original, "image/jpeg"),
      uploadFile(thumbnailKey, processed.thumbnail, "image/webp"),
    ]);

    const updated = await prisma.mediaPhoto.update({
      where: { id: photo.id },
      data: { originalKey, thumbnailKey },
    });
    return { photo: updated };
  } finally {
    // Quarantaine supprimée dans tous les cas (best-effort).
    await deleteMediaFile(input.quarantineKey).catch(() => {});
  }
}
