import { defineContract } from "@/lib/openapi/contract";
import { tillInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Postes de caisse enregistrés",
    description: "Postes actifs de l'église (ADR-0037) ; `current` désigne l'ordinateur qui fait la requête s'il est enregistré.",
    access: "bookshop:manage",
    accessNote: "dans l'église courante (responsables de l'équipe librairie compris)",
    response: "`[{ id, name, createdAt, lastUsedAt, current }]`",
  },
  POST: {
    summary: "Enregistrer cet ordinateur comme poste de caisse",
    description:
      "Le poste garde une clé dans un cookie longue durée (empreinte seule en base) : son lien de démarrage `/caisse` affiche alors un code de connexion rapide même quand personne n'y est connecté. Journalisé.",
    access: "bookshop:manage",
    accessNote: "dans l'église courante ; refusé pendant la reprise d'eLib",
    body: tillInputSchema,
    status: 201,
    response: "`{ id }` + cookie `koinonia-till`",
  },
});
