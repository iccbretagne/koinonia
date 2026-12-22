import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Mes accompagnements confiés",
    description: "Spec 105. Rendez-vous et suivis dont la session est l'accompagnant en charge, pour ajouter une personne au carnet.",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    query: z.object({ churchId: z.string() }),
    response: "Liste des accompagnements",
  },
});
