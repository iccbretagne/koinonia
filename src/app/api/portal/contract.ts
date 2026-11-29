import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { portalDocumentSchema } from "@/modules/portal/schemas";

export const saveSchema = z.object({ document: portalDocumentSchema, updatedAt: z.string().datetime().describe("`updatedAt` de la version modifiée") }).strict();

const accessNote = "`portal:publish` ou équipe de fonction `INTEGRATION` de l'église courante ; sinon 404";

export const contract = defineContract({
  GET: {
    summary: "Portail d'accueil de l'église courante",
    description: "Crée le portail au premier appel (document de départ, adresse reprise du nom court de l'église). Renvoie l'adresse permanente, le brouillon, l'état de publication et les problèmes de lisibilité.",
    access: "session",
    accessNote,
    response: "Portail : adresse, brouillon, publication, `issues`, `updatedAt`",
  },
  PUT: {
    summary: "Enregistrement du brouillon du portail",
    description: "Valide le document (blocs et destinations du portail, lisibilité, images du portail). 409 si le portail a changé depuis `updatedAt`. Journalisé.",
    access: "session",
    accessNote,
    body: saveSchema,
    response: "Portail enregistré",
  },
});
