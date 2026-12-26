import { defineContract } from "@/lib/openapi/contract";
import { notebookNoteSchema } from "@/modules/care/schemas";

export { notebookNoteSchema };

export const contract = defineContract({
  POST: {
    summary: "Ajouter une note d'entretien",
    description: "Spec 105. Compte rendu et sujets de prière chiffrés ; date et type en clair. Journalisé sans contenu.",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    body: notebookNoteSchema,
    response: "Identifiant de la note",
    status: 201,
  },
});
