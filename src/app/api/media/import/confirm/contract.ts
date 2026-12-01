import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const importConfirmSchema = z.object({
  itemId: z.string().min(1).max(64),
});

export const contract = defineContract({
  POST: {
    summary: "Confirmation d'une photo importée par ticket",
    description:
      "Suite de `POST /api/media/import/sign`, mêmes contrôles du ticket et des droits de l'auteur. L'élément doit appartenir au ticket (404 sinon). Le contenu réel est contrôlé (JPEG, PNG ou WebP, 50 Mo au plus, empreinte égale à celle annoncée) puis traité comme un envoi depuis l'écran ; la photo est créée **validée** (`APPROVED`), au nom de l'auteur du ticket. La quarantaine est supprimée dans tous les cas.",
    access: "public",
    accessNote: "ticket d'import `kmi_…` en en-tête ; droits de l'auteur réévalués à chaque appel",
    body: importConfirmSchema,
    response: "`{ status: \"PROCESSED\", photoId }`, `{ status: \"DUPLICATE\" }` ou `{ status: \"REJECTED\", reason }`",
  },
});
