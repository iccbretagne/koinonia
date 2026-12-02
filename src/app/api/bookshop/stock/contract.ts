import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Stock de la librairie",
    description: "Calculé à la lecture : par livre et par origine, réceptions + ajustements appliqués. Un pack vaut le nombre de packs complets constituables. `low` ne garde que les livres actifs à leur seuil de stock faible ou en dessous.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    query: z.object({ q: z.string().optional(), low: z.enum(["0", "1", "true", "false"]).optional() }),
    response: "`{ stock }`",
  },
});
