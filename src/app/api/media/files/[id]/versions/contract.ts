import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const postSchema = z.object({
  filename: z.string().min(1).max(255),
  contentType: z.string().min(1),
  size: z.number().int().positive(),
  notes: z.string().max(2000).optional(),
});

export const contract = defineContract({
  GET: {
    summary: "Versions d'un fichier média",
    access: "media:view",
    accessNote: "dans l'église du conteneur du fichier ; ou équipe de l'activité, ou membre de la Communication",
    response: "`{ data: [...] }` : versions (la plus récente d'abord) avec auteur et URL signée de lecture (`streamUrl`, `null` si indisponible)",
  },
  POST: {
    summary: "Nouvelle version d'un fichier média",
    description: "Crée la version suivante, repasse le fichier en `IN_REVIEW` et retourne une URL de dépôt présignée valable une heure. Mêmes types et même taille maximale qu'au premier dépôt (400 sinon). Les photos ne se versionnent pas (400).",
    access: "media:upload",
    accessNote: "dans l'église du conteneur du fichier ; ou équipe de l'activité, ou membre de la Communication",
    body: postSchema,
    response: "`{ version, uploadUrl, expiresIn }`",
    status: 201,
  },
});
