import { ApiError } from "@/lib/api-utils";

/**
 * Bornes des depots de fichiers media (visuels, videos) — hors photos, qui ont leurs
 * propres bornes dans `image.ts` (`MAX_PHOTO_SIZE`).
 *
 * Partagee par la route de signature (borne annoncee, refus precoce) et par la
 * confirmation de depot (borne reellement constatee sur l'objet depose, spec 029) :
 * une seule valeur, deux points d'application.
 */
export const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500 MB

/** Types acceptés pour un visuel ou une vidéo : première version comme versions suivantes. */
export const ALLOWED_FILE_MIME_TYPES: ReadonlySet<string> = new Set([
  "image/jpeg", "image/png", "image/webp", "image/svg+xml", "application/pdf",
  "video/mp4", "video/quicktime", "video/webm",
]);

/** Refus précoce sur le type et la taille annoncés, avant de signer une URL de dépôt. */
export function validateMediaFile(contentType: string, size: number): void {
  if (!ALLOWED_FILE_MIME_TYPES.has(contentType)) {
    throw new ApiError(400, `Type MIME non supporté : ${contentType}`);
  }
  if (size > MAX_FILE_SIZE) {
    throw new ApiError(400, `Fichier trop lourd (max ${MAX_FILE_SIZE / 1024 / 1024}MB)`);
  }
}
