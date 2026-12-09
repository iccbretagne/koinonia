import { defineContract } from "@/lib/openapi/contract";

const accessNote =
  "accompagnant en charge du suivi, `care:qualify` ou équipe MSDP, dans l'église du suivi ; sinon 404";

export const contract = defineContract({
  PUT: {
    summary: "Ouvrir un suivi de nouveau converti au berger",
    description:
      "Le berger de la famille de la personne voit alors les étapes et les formations du suivi, jamais les notes ni l'historique (spec 100). Journalisé dans l'historique du suivi.",
    access: "session",
    accessNote,
    response: "Suivi mis à jour",
  },
  DELETE: {
    summary: "Refermer un suivi de nouveau converti au berger",
    description: "Le berger ne voit plus que l'existence du suivi et le nom du référent. Journalisé.",
    access: "session",
    accessNote,
    response: "Suivi mis à jour",
  },
});
