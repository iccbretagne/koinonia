import { defineContract } from "@/lib/openapi/contract";
import { settlementSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  POST: {
    summary: "Reversement à une origine",
    description: "Payé depuis la caisse de la librairie, ou depuis un compte de trésorerie de l'église (`treasuryAccountId` : compte actif, mois ouvert, trésorerie active — repris en sortie dans son registre). Journalisé.",
    access: "bookshop:treasury",
    accessNote: "dans l'église courante",
    body: settlementSchema,
    status: 201,
    response: "`{ id }`",
  },
});
