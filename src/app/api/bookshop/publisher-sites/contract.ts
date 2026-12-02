import { defineContract } from "@/lib/openapi/contract";
import { publisherSiteInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Boutiques en ligne des éditeurs",
    description: "Interrogées par la recherche de fiche par ISBN.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église courante",
    response: "`{ sites }`",
  },
  POST: {
    summary: "Nouvelle boutique d'éditeur",
    description: "Adresse https ; un éditeur n'a qu'une boutique (409 sinon). Journalisée.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église courante",
    body: publisherSiteInputSchema,
    status: 201,
    response: "Boutique créée",
  },
});
