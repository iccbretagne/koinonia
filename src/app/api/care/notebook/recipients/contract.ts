import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Accompagnants à qui transmettre des notes",
    description: "Spec 105. Profils pastoraux liés à un compte et accompagnants possibles de l'église, hors la session.",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    query: z.object({ churchId: z.string() }),
    response: "Liste des destinataires possibles",
  },
});
