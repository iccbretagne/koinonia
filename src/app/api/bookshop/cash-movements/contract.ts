import { defineContract } from "@/lib/openapi/contract";
import { cashMovementSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  POST: {
    summary: "Mouvement de la caisse de la librairie",
    description: "Remise (dépôt en banque, remise à la trésorerie : sort de la librairie) ou apport, en espèces ou Wero. Une remise sur un compte de trésorerie de l'église (`treasuryAccountId` : compte actif, mois ouvert) y est reprise en entrée. Journalisé.",
    access: "bookshop:treasury",
    accessNote: "dans l'église courante",
    body: cashMovementSchema,
    status: 201,
    response: "`{ id }`",
  },
});
