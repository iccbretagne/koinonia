import { defineContract } from "@/lib/openapi/contract";
import { overviewQuerySchema } from "@/modules/finance-delegation/schemas";

export const contract = defineContract({
  GET: {
    summary: "Personnes qui peuvent piloter les comptes d'une autre église",
    description: "Comptes qui traitent déjà la comptabilité de l'église (`accounting:manage`) : nom seulement, sans email.",
    access: "church:settings",
    accessNote: "dans l'église de `churchId`",
    query: overviewQuerySchema,
    response: "`[{ userId, name, accountant }]`",
  },
});
