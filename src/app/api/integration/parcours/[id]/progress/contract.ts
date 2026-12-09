import { defineContract } from "@/lib/openapi/contract";
import { journeyProgressSchema } from "@/modules/integration/schemas";

export const progressSchema = journeyProgressSchema;

export const contract = defineContract({
  PUT: {
    summary: "Cocher un jalon du suivi d'un arrivant",
    description:
      "Coche (date à maintenant) ou décoche un jalon simple ou une étape d'un jalon à étapes (spec 102). Le jalon doit être actif et de l'église du dossier. Journalisé.",
    access: "integration:manage",
    accessNote:
      "dans l'église du dossier ; ou l'une des équipes choisies dans le paramétrage du jalon (Intégration, pôle formation, MSDP, référent MSDP de la personne)",
    body: progressSchema,
    response: "Avancement complet du dossier (`key`, `reachedAt`)",
  },
});
