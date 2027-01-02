import { defineContract } from "@/lib/openapi/contract";
import { contextSchema } from "@/modules/finance-delegation/schemas";

export const contract = defineContract({
  PUT: {
    summary: "Église affichée dans l'espace Finances",
    description:
      "Choisit les comptes montrés par l'espace Finances : ceux d'une église pilotée au titre de l'église courante, ou les siens (`churchId` nul). Contexte d'affichage seulement : chaque requête revérifie les droits.",
    access: "session",
    accessNote: "l'église visée doit être pilotée par l'appelant au titre de son église courante (403 sinon)",
    body: contextSchema,
    response: "`{ churchId }`",
  },
});
