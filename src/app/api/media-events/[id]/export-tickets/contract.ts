import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Tickets d'export actifs d'un événement médias",
    description:
      "Tickets d'export ni révoqués ni expirés (épuisés compris), les plus récents d'abord (spec 096). Accès à la galerie médias dans l'église de l'événement, sinon 404. `media:manage` (par rôle dans l'église de l'événement) voit tous les tickets, les autres seulement les leurs. `served` = photos distinctes servies ; `written`, `present`, `errors` = résultats rapportés par le script. Le jeton n'est jamais rendu.",
    access: "session",
    accessNote: "accès à la galerie médias dans l'église de l'événement (`media:view`, équipes médias, Ministre médias, accès nominatif)",
    response:
      "`[{ id, author: { id, name }, createdAt, expiresAt, maxFiles, served, written, present, errors, state }]`, `state` ∈ `ACTIVE | EXHAUSTED`",
  },
});
