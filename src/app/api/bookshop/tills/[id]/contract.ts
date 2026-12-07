import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  DELETE: {
    summary: "Retirer un poste de caisse",
    description: "Son lien de démarrage n'affiche plus de code (poste volé, ordinateur remplacé). Retirer l'ordinateur qui fait la requête efface aussi son cookie. Journalisé.",
    access: "bookshop:manage",
    accessNote: "dans l'église du poste",
    params: z.object({ id: z.string() }),
    response: "`{ ok: true }`",
  },
});
