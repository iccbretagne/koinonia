import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  DELETE: {
    summary: "Révocation d'un ticket d'export",
    description:
      "Effet immédiat sur les appels suivants du script ; les fichiers déjà écrits restent sur le PC (spec 096). Ticket d'un autre événement : 404. Idempotent. Journalisé.",
    access: "media:manage",
    accessNote: "par rôle dans l'église de l'événement ; ou auteur du ticket",
    response: "`{ revoked: true }`",
  },
});
