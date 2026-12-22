import { defineContract } from "@/lib/openapi/contract";
import { notebookTransmitSchema } from "@/modules/care/schemas";

export { notebookTransmitSchema };

export const contract = defineContract({
  POST: {
    summary: "Transmettre des notes à un autre accompagnant",
    description:
      "Spec 105. Notes d'une seule personne du carnet. Le destinataire (profil pastoral lié ou accompagnant possible de l'église) en reçoit une **copie** rechiffrée dans son carnet, rangée sous la même personne ; l'original reste à son auteur. Notification sans nom ni contenu.",
    access: "session",
    accessNote: "auteur du carnet seulement (profil pastoral lié ou accompagnant possible) ; aucune permission de rôle ne l’ouvre, Super Admin compris (ADR-0039)",
    body: notebookTransmitSchema,
    response: "Nombre de notes transmises",
  },
});
