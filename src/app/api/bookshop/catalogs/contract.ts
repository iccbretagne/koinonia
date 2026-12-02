import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Librairies qui partagent leur catalogue",
    description: "Églises fournisseurs dont le partage est actif envers l'église courante (ADR-0036).",
    access: "bookshop:order",
    accessNote: "dans l'église courante, invitée ; aucun droit n'est évalué dans l'église fournisseur",
    response: "`[{ id, name }]`",
  },
});
