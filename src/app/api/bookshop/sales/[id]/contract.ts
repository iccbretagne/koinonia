import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Détail d'une vente ou d'un avoir",
    description: "Lignes (avec les unités déjà rendues), règlements, typologie de l'acheteur.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église de la vente",
    params: z.object({ id: z.string() }),
    response: "Vente",
  },
});
