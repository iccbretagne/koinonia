import { defineContract } from "@/lib/openapi/contract";
import { sessionOpenSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Sessions de caisse",
    description: "Les 60 plus récentes, avec nombre de ventes, recette et totaux par moyen de paiement.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    response: "`{ sessions }`",
  },
  POST: {
    summary: "Ouverture d'une session de caisse",
    description: "Fond de caisse et, si besoin, événement de l'église. Une seule session ouverte par église (409 sinon). Journalisée.",
    access: "bookshop:sell",
    accessNote: "ou équipe Librairie (ou `bookshop:manage`), dans l'église courante",
    body: sessionOpenSchema,
    status: 201,
    response: "Session ouverte",
  },
});
