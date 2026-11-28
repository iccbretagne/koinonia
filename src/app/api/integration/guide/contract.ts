import { defineContract } from "@/lib/openapi/contract";

const accessNote =
  "Lecteurs du guide de l'église courante (équipes `INTEGRATION` et `MSDP`, bergers et co-bergers) et rédacteurs (`integration:manage`, responsable d'un département `INTEGRATION`) ; sinon 404";

export const contract = defineContract({
  GET: {
    summary: "Guide du conseiller (version publiée)",
    description:
      "Spec 094. Contenu privé : uniquement l'instantané publié, sans chapitres ni blocs masqués ; jamais le brouillon. `published` est nul tant que rien n'est publié. Aucune lecture n'est journalisée. Réponse `private, no-store`.",
    access: "session",
    accessNote,
    response: "`{ published: { document, publishedAt } | null, canEdit }`",
  },
});
