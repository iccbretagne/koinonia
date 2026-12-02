import { defineContract } from "@/lib/openapi/contract";
import { statsQuerySchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Statistiques de la librairie",
    description: "Sur une période (jours de Paris, `du`/`au` inclus ; défaut : 30 derniers jours) : chiffre d'affaires net, avoirs, nombre de ventes, panier moyen ; par jour, par livre, par origine (CA, part due), par moyen de paiement, par typologie d'acheteur (genre, âge, STAR, sans donnée nominative) ; stock dormant (en stock, aucune vente depuis 90 jours).",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    query: statsQuerySchema,
    response: "Statistiques",
  },
});
