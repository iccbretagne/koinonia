import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Trésorerie de la librairie",
    description: "Soldes de la caisse (espèces, Wero : ventes, écarts de clôture, apports, remises, reversements payés depuis la caisse), autres moyens encaissés, dû par origine (part figée des ventes − reversements), reversements et mouvements récents, journées des 60 derniers jours avec le lien Metanoia.",
    access: "bookshop:treasury",
    accessNote: "dans l'église courante",
    response: "Synthèse",
  },
});
