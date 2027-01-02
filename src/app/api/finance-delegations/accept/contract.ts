import { defineContract } from "@/lib/openapi/contract";
import { acceptSchema } from "@/modules/finance-delegation/schemas";

export const contract = defineContract({
  POST: {
    summary: "Accepter le pilotage des comptes d'une autre église",
    description:
      "Consomme le code (usage unique) et désigne les personnes : nommées parmi celles qui traitent déjà la comptabilité de l'église qui pilote, ou toute l'équipe compta. Les Admins des deux églises et les personnes désignées sont prévenus. 10 essais par minute et par compte.",
    access: "church:settings",
    accessNote: "dans l'église qui pilote (`churchId`)",
    body: acceptSchema,
    status: 201,
    response: "`{ id }`",
  },
});
