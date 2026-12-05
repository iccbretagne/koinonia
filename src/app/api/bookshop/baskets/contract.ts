import { defineContract } from "@/lib/openapi/contract";
import { basketInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Paniers envoyés du téléphone",
    description: "Paniers non pris de l'église, envoyés depuis moins de 24 h, les plus anciens d'abord (20 au plus). La caisse les interroge toutes les 3 s.",
    access: "bookshop:sell",
    accessNote: "dans l'église courante (équipe librairie comprise)",
    response: "`[{ id, createdAt, by, lines, count, buyer: { gender, age, star } }]`",
  },
  POST: {
    summary: "Envoyer un panier à la caisse",
    description: "Livres actifs du catalogue (100 lignes au plus) et, facultatif, profil de l'acheteur sans nom (genre, tranche d'âge, STAR), prérempli à l'encaissement. Enregistré en base : il survit à un redémarrage.",
    access: "bookshop:sell",
    accessNote: "dans l'église courante",
    body: basketInputSchema,
    status: 201,
    response: "`{ id }`",
  },
});
