import { defineContract } from "@/lib/openapi/contract";
import { inventoryInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  POST: {
    summary: "Inventaire de la librairie",
    description: "Quantités comptées par livre et par origine : un ajustement « Inventaire » est créé pour chaque écart avec le stock constaté au moment de l'envoi (sous verrou). Appliqués d'office pour un responsable, en attente de relecture sinon. Journalisé.",
    access: "bookshop:sell",
    accessNote: "ou équipe Librairie (ou `bookshop:manage`), dans l'église courante",
    body: inventoryInputSchema,
    response: "`{ adjustments, status }`",
  },
});
