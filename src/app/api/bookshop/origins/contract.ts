import { defineContract } from "@/lib/openapi/contract";
import { originInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Origines de stock de la librairie",
    description: "Par priorité (1 = vendue en premier), archivées comprises.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    response: "`{ origins }`",
  },
  POST: {
    summary: "Nouvelle origine de stock",
    description: "Nom unique dans l'église (409 sinon). Journalisée.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église courante",
    body: originInputSchema,
    status: 201,
    response: "Origine créée",
  },
});
