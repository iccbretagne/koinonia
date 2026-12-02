import { defineContract } from "@/lib/openapi/contract";
import { statsQuerySchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Export XLSX des statistiques de la librairie",
    description: "Classeur d'une feuille par rubrique (synthèse, jours, livres, origines, moyens, typologie, stock dormant), même période que l'écran.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    query: statsQuerySchema,
    response: "Fichier `.xlsx`",
  },
});
