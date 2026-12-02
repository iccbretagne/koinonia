import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  DELETE: {
    summary: "Révocation d'un ticket d'import",
    description:
      "Effet immédiat sur les envois suivants ; les photos déjà importées restent (spec 095). Ticket d'un autre événement : 404. Idempotent. Journalisé.",
    access: "media:manage",
    accessNote: "par rôle dans l'église de l'événement ; ou auteur du ticket",
    response: "`{ revoked: true }`",
  },
});
