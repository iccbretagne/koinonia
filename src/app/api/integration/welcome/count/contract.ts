import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { WELCOME_COUNT_KEYS } from "@/modules/integration/schemas";

export const countSchema = z.object({
  eventId: z.string().min(1),
  key: z.enum(WELCOME_COUNT_KEYS),
  value: z.number().int().min(0).max(100000).nullable(),
});

export const contract = defineContract({
  PUT: {
    summary: "Comptage de l'accueil du dimanche",
    description:
      "Écrit une rubrique de la section Intégration du compte rendu de l'événement (créé au besoin) : nouveaux arrivants hommes, femmes, de passage, nouveaux convertis, renouvellement de vœux. " +
      "Même donnée que le compte rendu ; écriture clé par clé sous verrou (deux téléphones ne s'écrasent pas). 400 si aucun compte rendu n'est attendu pour l'événement. Journalisé.",
    access: "integration:manage",
    accessNote: "ou équipe Intégration de l'église de l'événement ; sinon 404",
    body: countSchema,
    response: "Comptage à jour de la section Intégration",
  },
});
