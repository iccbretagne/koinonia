import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Tickets d'import actifs d'un événement médias",
    description:
      "Tickets ni révoqués ni expirés (épuisés compris), les plus récents d'abord (spec 095). `media:manage` (par rôle dans l'église de l'événement) voit tous les tickets, les autres seulement les leurs. Le jeton n'est jamais rendu.",
    access: "media:view",
    accessNote: "dans l'église de l'événement ; ou équipe Photos, ou membre de la Communication",
    response:
      "`[{ id, author: { id, name }, createdAt, expiresAt, maxFiles, received, processed, duplicates, rejected, state }]`, `state` ∈ `ACTIVE | EXHAUSTED`",
  },
});
