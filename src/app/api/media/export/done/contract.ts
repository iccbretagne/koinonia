import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const exportDoneSchema = z.object({
  photoId: z.string().min(1).max(64),
  status: z.enum(["WRITTEN", "PRESENT", "ERROR"]),
  reason: z.string().max(255).optional(),
});

export const contract = defineContract({
  POST: {
    summary: "Résultat d'une photo exportée par ticket",
    description:
      "Le script rapporte le sort d'une photo servie par `POST /api/media/export/sign` : écrite (`WRITTEN`), déjà présente à l'identique dans le dossier (`PRESENT`) ou en erreur (`ERROR`, motif). Mêmes contrôles du ticket et des droits de l'auteur. Photo jamais servie par ce ticket : 404. Idempotent (le dernier résultat l'emporte).",
    access: "public",
    accessNote: "ticket d'export `kme_…` en en-tête ; droits de l'auteur réévalués à chaque appel",
    body: exportDoneSchema,
    response: "`{ ok: true }`",
  },
});
