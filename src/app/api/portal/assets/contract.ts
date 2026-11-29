import { defineContract } from "@/lib/openapi/contract";

const accessNote = "`portal:publish` ou équipe de fonction `INTEGRATION` de l'église courante ; sinon 404";

export const contract = defineContract({
  GET: {
    summary: "Images du portail",
    description: "Images de l'église courante, avec les emplacements du brouillon et de la version publiée qui les utilisent.",
    access: "session",
    accessNote,
    response: "Liste d'images avec `usedIn.draft` et `usedIn.published`",
  },
  POST: {
    summary: "Dépôt d'une image du portail",
    description:
      "Formulaire multipart : `file` (JPEG, PNG, WebP ou SVG, 8 Mo au plus, type vérifié sur le contenu), `alt` (texte alternatif, obligatoire) et `name` (facultatif). Mêmes traitements que les images de site d'événement : variantes WebP sans métadonnées, aucun SVG stocké. Journalisé.",
    access: "session",
    accessNote,
    body: { contentType: "multipart/form-data", description: "Champs `file`, `alt`, `name`" },
    response: "`{ id, width, height }`",
  },
});
