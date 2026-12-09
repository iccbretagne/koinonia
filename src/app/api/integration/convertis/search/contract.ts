import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const searchQuerySchema = z.object({
  churchId: z.string().min(1),
  q: z.string().trim().min(2).max(100),
});

export const contract = defineContract({
  GET: {
    summary: "Recherche d'une fiche existante avant la saisie d'un nouveau converti",
    description:
      "Fiches d'accueil non archivées de l'église dont le prénom, le nom ou le téléphone contient la recherche (10 au plus), avec la présence d'un suivi MSDP — pour rattacher plutôt que créer un doublon (spec 100).",
    access: "integration:manage",
    accessNote: "ou `care:qualify`, ou équipe MSDP de l'église ; sinon 404",
    query: searchQuerySchema,
    response: "Liste `{ id, name, phone, newcomer, hasFollowUp }`",
  },
});
