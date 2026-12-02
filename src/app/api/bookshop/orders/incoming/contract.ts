import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Commandes reçues d'autres églises",
    description: "Commandes envoyées à la librairie de l'église courante (jamais les brouillons) : quantités par titre et, par sachet, le libellé « Prénom I. » seulement — ni nom complet ni téléphone.",
    access: "bookshop:manage",
    accessNote: "dans l'église courante, fournisseur",
    response: "`[{ id, status, client, books, unavailable, total, titles, bags: [{ label, lines }] }]`",
  },
});
