import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  DELETE: {
    summary: "Retirer un partage du catalogue",
    description: "Journalisé. Plus de nouvelle commande ni d'envoi ; les commandes envoyées restent traitables jusqu'à leur clôture.",
    access: "bookshop:manage",
    accessNote: "dans l'église fournisseur du partage",
    params: z.object({ id: z.string() }),
    response: "`{ ok: true }`",
  },
});
