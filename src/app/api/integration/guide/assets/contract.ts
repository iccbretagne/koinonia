import { defineContract } from "@/lib/openapi/contract";

const accessNote = "Rédacteurs du guide de l'église courante ; un lecteur reçoit 403, les autres 404";

export const contract = defineContract({
  GET: {
    summary: "Images et documents du guide du conseiller",
    description: "Fichiers du guide de l'église courante, avec les emplacements du brouillon et de la version publiée qui les utilisent.",
    access: "session",
    accessNote,
    response: "Liste avec `kind` (`image`, `pdf`) et `usedIn.draft`, `usedIn.published`",
  },
  POST: {
    summary: "Dépôt d'une image ou d'un document PDF du guide",
    description:
      "Formulaire multipart : `file`, `kind` (`image` par défaut, ou `pdf`), `alt` (obligatoire pour une image) et `name` (titre du document, facultatif). Image : JPEG, PNG, WebP ou SVG, 8 Mo, réencodée en WebP. Document : PDF seulement, 10 Mo. Type vérifié sur le contenu. Stockage privé, aucune adresse publique. Journalisé.",
    access: "session",
    accessNote,
    body: { contentType: "multipart/form-data", description: "Champs `file`, `kind`, `alt`, `name`" },
    response: "`{ id }`",
  },
});
