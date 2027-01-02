import { defineContract } from "@/lib/openapi/contract";
import { directSchema } from "@/modules/finance-delegation/schemas";

export const contract = defineContract({
  POST: {
    summary: "Mise en place directe d'un pilotage financier",
    description: "Active la délégation sans code, avec ses droits et ses personnes. Tous les Admins des deux églises sont prévenus. 409 si les comptes sont déjà confiés.",
    access: "superAdmin",
    body: directSchema,
    status: 201,
    response: "`{ id }`",
  },
});
