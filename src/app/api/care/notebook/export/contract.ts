import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Export PDF de mes notes d'entretien",
    description:
      "Spec 105. Une personne ⇒ un PDF ; plusieurs ⇒ un PDF unique (`format=pdf`) ou une archive d'un PDF par personne (`format=zip`). Période facultative (`from`, `to`, AAAA-MM-JJ). Généré à la demande, jamais stocké ; journalisé sans contenu (`EXPORT`, nombres seulement). 404 si une personne n'est pas à la session.",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    query: z.object({
      churchId: z.string(),
      contactIds: z.string().describe("Identifiants séparés par des virgules"),
      from: z.string().optional(),
      to: z.string().optional(),
      format: z.enum(["pdf", "zip"]).optional(),
    }),
    response: "PDF ou archive ZIP à télécharger",
    responseType: "application/pdf",
  },
});
