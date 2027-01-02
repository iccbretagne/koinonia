import { defineContract } from "@/lib/openapi/contract";
import { createSchema, overviewQuerySchema } from "@/modules/finance-delegation/schemas";

export const contract = defineContract({
  GET: {
    summary: "Délégations de pilotage financier d'une église",
    description: "Ce que l'église confie (`given`, une seule délégation vivante) et les comptes qu'elle pilote (`received`). Jamais le code.",
    access: "church:settings",
    accessNote: "dans l'église de `churchId`",
    query: overviewQuerySchema,
    response: "`{ given, received }`",
  },
  POST: {
    summary: "Code pour confier ses comptes",
    description:
      "Crée une délégation en attente et rend un code à usage unique, valable 24 h, montré une seule fois (empreinte seule en base). Remplace un code précédent ; refusé (409) si une délégation est déjà active. Tous les Admins de l'église sont prévenus. 10 par minute et par compte.",
    access: "church:settings",
    accessNote: "dans l'église qui confie ses comptes",
    body: createSchema,
    status: 201,
    response: "`{ id, code, expiresAt }`",
  },
});
