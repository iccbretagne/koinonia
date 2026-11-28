import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const publishSchema = z.object({ updatedAt: z.string().datetime().describe("`updatedAt` du brouillon à publier") }).strict();

const accessNote = "Rédacteurs du guide de l'église courante ; un lecteur reçoit 403, les autres 404";

export const contract = defineContract({
  POST: {
    summary: "Publication du guide du conseiller",
    description: "Publie le brouillon tel que lu par l'appelant ; 409 s'il a changé depuis `updatedAt`. La publication ne rend rien public. Journalisé.",
    access: "session",
    accessNote,
    body: publishSchema,
    response: "Guide publié",
  },
  DELETE: {
    summary: "Retrait du guide du conseiller",
    description: "Les lecteurs ne voient plus rien ; le brouillon est conservé. Journalisé.",
    access: "session",
    accessNote,
    response: "Guide retiré",
  },
});
