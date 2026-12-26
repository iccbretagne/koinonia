import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { notebookContactCreateSchema } from "@/modules/care/schemas";

export { notebookContactCreateSchema };

export const contract = defineContract({
  GET: {
    summary: "Personnes de mon carnet d'entretiens",
    description: "Spec 105. Noms déchiffrés à la lecture, triés ; nombre de notes et date de la dernière. 503 si la clé de chiffrement manque.",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    query: z.object({ churchId: z.string() }),
    response: "Liste des personnes du carnet de la session",
  },
  POST: {
    summary: "Ajout d'une personne au carnet",
    description:
      "Par son nom, ou depuis un rendez-vous ou un suivi confié à la session (nom repris s'il n'est pas fourni). Nom chiffré. 404 si la session ne peut pas tenir de carnet dans l'église.",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    body: notebookContactCreateSchema,
    response: "Identifiant de la personne créée",
    status: 201,
  },
});
