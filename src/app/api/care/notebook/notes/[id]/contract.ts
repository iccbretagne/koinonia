import { defineContract } from "@/lib/openapi/contract";
import { notebookNoteSchema } from "@/modules/care/schemas";

export { notebookNoteSchema };

export const contract = defineContract({
  PATCH: {
    summary: "Corriger une note d'entretien",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    body: notebookNoteSchema,
    response: "Confirmation",
  },
  DELETE: {
    summary: "Supprimer une note d'entretien",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    response: "Confirmation",
  },
});
