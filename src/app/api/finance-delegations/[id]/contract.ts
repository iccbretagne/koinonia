import { defineContract } from "@/lib/openapi/contract";
import { updateSchema } from "@/modules/finance-delegation/schemas";

export const contract = defineContract({
  PATCH: {
    summary: "Modifier un pilotage financier",
    description:
      "Les droits (`capabilities`) se changent depuis l'église qui confie ses comptes, les personnes (`people`) depuis celle qui pilote. Effet immédiat ; journalisé des deux côtés, tous les Admins sont prévenus.",
    access: "church:settings",
    accessNote: "`capabilities` : dans l'église qui confie ; `people` : dans l'église qui pilote. Sans droit dans aucune des deux : 404",
    body: updateSchema,
    response: "`{ updated }`",
  },
  DELETE: {
    summary: "Mettre fin à un pilotage financier",
    description: "Retrait immédiat (ou annulation d'un code en attente), par l'une ou l'autre église. Les écritures déjà faites restent dans l'église pilotée.",
    access: "church:settings",
    accessNote: "dans l'une des deux églises ; 404 sinon",
    response: "`{ revoked }`",
  },
});
