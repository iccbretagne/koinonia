import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { guideDocumentSchema } from "@/modules/integration/schemas";

export const saveSchema = z.object({ document: guideDocumentSchema, updatedAt: z.string().datetime().describe("`updatedAt` de la version modifiée") }).strict();

const accessNote = "Rédacteurs du guide de l'église courante (`integration:manage`, responsable d'un département `INTEGRATION`) ; un lecteur reçoit 403, les autres 404";

export const contract = defineContract({
  GET: {
    summary: "Brouillon du guide du conseiller",
    description: "Crée le guide au premier appel (structure de départ). Renvoie le brouillon, l'état de publication et les problèmes de lisibilité.",
    access: "session",
    accessNote,
    response: "Guide : brouillon, publication, `issues`, `updatedAt`",
  },
  PUT: {
    summary: "Enregistrement du brouillon du guide",
    description: "Valide le document (blocs et destinations du guide, un niveau de sous-chapitres, 40 pages, lisibilité, images et PDF de ce guide). 409 si le guide a changé depuis `updatedAt`. Journalisé.",
    access: "session",
    accessNote,
    body: saveSchema,
    response: "Guide enregistré",
  },
});
