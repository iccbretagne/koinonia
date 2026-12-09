import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { journeyMilestonesSchema } from "@/modules/integration/schemas";

export const putSchema = journeyMilestonesSchema;

export const contract = defineContract({
  GET: {
    summary: "Jalons du suivi des arrivants",
    description:
      "Paramétrage complet des jalons de l'église (spec 102), archivés compris, avec le nombre de coches de chaque jalon et de chaque étape. " +
      "Une église sans jalon reçoit d'abord le jeu par défaut (Famille, Formation, Assiduité, Service, Discipolat).",
    access: "integration:manage",
    accessNote: "ou responsable d'un département de fonction INTEGRATION",
    query: z.object({ churchId: z.string().describe("Église visée") }),
    response: "Jalons dans l'ordre, avec leurs étapes",
  },
  PUT: {
    summary: "Paramétrage des jalons du suivi des arrivants",
    description:
      "Remplace le paramétrage (l'ordre reçu est l'ordre d'affichage). Un jalon ou une étape déjà cochés ne se suppriment pas : 409, il faut les archiver. " +
      "Ajouter des étapes à un jalon déjà coché comme jalon simple : 409. Journalisé.",
    access: "integration:manage",
    accessNote: "ou responsable d'un département de fonction INTEGRATION",
    body: putSchema,
    response: "Paramétrage enregistré",
  },
});
