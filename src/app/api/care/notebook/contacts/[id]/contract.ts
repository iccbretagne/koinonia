import { defineContract } from "@/lib/openapi/contract";
import { notebookContactRenameSchema } from "@/modules/care/schemas";

export { notebookContactRenameSchema };

export const contract = defineContract({
  GET: {
    summary: "Fiche d'une personne de mon carnet et ses notes",
    description: "Spec 105. Notes déchiffrées, plus récentes d'abord. 404 pour toute personne d'un autre auteur.",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    response: "Personne et notes",
  },
  PATCH: {
    summary: "Renommer une personne du carnet",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    body: notebookContactRenameSchema,
    response: "Confirmation",
  },
  DELETE: {
    summary: "Retirer une personne du carnet",
    description: "Supprime aussi toutes ses notes. Journalisé sans contenu (nombre de notes seulement).",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    response: "Confirmation",
  },
});
