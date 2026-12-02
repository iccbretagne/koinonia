import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Recherche d'une fiche de livre par ISBN ou par titre",
    description: "Interroge les boutiques d'éditeurs déclarées (Shopify), Google Books et, pour un ISBN, Open Library. Adresses https du réseau public seulement, sans redirection, 5 s et 1 Mo par réponse ; un fournisseur injoignable est ignoré. Rien n'est enregistré : les suggestions préremplissent la fiche. 12 suggestions au plus.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église courante",
    query: z.object({ q: z.string(), publisher: z.string().optional() }),
    response: "`{ isbn, suggestions }`",
  },
});
