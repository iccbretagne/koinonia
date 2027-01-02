import { defineContract } from "@/lib/openapi/contract";
import { previewSchema } from "@/modules/finance-delegation/schemas";

export const contract = defineContract({
  POST: {
    summary: "Lecture d'un code de pilotage",
    description: "Montre l'église qui confie ses comptes et les droits proposés ; rien n'est modifié. Code inconnu, expiré ou utilisé : même réponse 404. 10 essais par minute et par compte.",
    access: "church:settings",
    accessNote: "dans l'église qui piloterait (`churchId`)",
    body: previewSchema,
    response: "`{ owner, capabilities }`",
  },
});
