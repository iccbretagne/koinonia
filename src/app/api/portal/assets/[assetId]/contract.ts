import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

const accessNote = "`portal:publish` ou équipe de fonction `INTEGRATION` de l'église courante ; sinon 404";

export const contract = defineContract({
  GET: {
    summary: "Image du portail (équipe)",
    description: "Pour l'aperçu du brouillon, publiée ou non. 404 si l'image n'appartient pas au portail de l'église courante.",
    query: z.object({ w: z.coerce.number().int().optional().describe("Largeur voulue (variante la plus proche par le haut)") }),
    access: "session",
    accessNote,
    response: "Image WebP",
    responseType: "image/webp",
  },
  DELETE: {
    summary: "Suppression d'une image du portail",
    description: "409 si le brouillon ou la version publiée l'utilisent. Journalisé.",
    access: "session",
    accessNote,
    response: "`{ deleted: true }`",
  },
});
