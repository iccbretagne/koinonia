import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const publishSchema = z.object({ updatedAt: z.string().datetime().describe("`updatedAt` du brouillon à publier") }).strict();

const accessNote = "`portal:publish` ou responsable d'un département `INTEGRATION` de l'église courante ; un membre de l'équipe reçoit 403";

export const contract = defineContract({
  POST: {
    summary: "Publication du portail",
    description: "Publie le brouillon tel que lu par l'appelant ; 409 s'il a changé depuis `updatedAt`. Journalisé.",
    access: "session",
    accessNote,
    body: publishSchema,
    response: "Portail publié",
  },
  DELETE: {
    summary: "Retrait du portail",
    description: "La page publique et ses images répondent aussitôt « non disponible ». Le brouillon est conservé. Journalisé.",
    access: "session",
    accessNote,
    response: "Portail retiré",
  },
});
