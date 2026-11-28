import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { PRIVACY_NOTICE_MAX } from "@/modules/integration/schemas";

export const delay = z.number().int().min(1).max(365);

export const schema = z.object({
  churchId: z.string().min(1),
  recontactDelayDays: delay,
  missionDelayDays: delay,
  // Prise de contact (spec 094). Absents ⇒ inchangés. Texte simple ; vide ⇒ texte par défaut.
  privacyNotice: z.string().max(PRIVACY_NOTICE_MAX).nullable().optional(),
  intentionChoiceEnabled: z.boolean().optional(),
});

export const contract = defineContract({
  GET: {
    summary: "Délais de relance de l'intégration",
    description: "Délais avant relance des demandes en attente (spec 051), texte d'information sur les données et choix de l'intention du formulaire public (spec 094).",
    access: "integration:manage",
    accessNote: "ou responsable d'un département de fonction INTEGRATION ; un simple membre de l'équipe ou un berger est refusé",
    query: z.object({ churchId: z.string().describe("Église visée") }),
    response: "Réglages de l'église (délais en jours, texte d'information, choix de l'intention)",
  },
  PUT: {
    summary: "Modification des réglages de l'intégration",
    access: "integration:manage",
    accessNote: "ou responsable d'un département de fonction INTEGRATION",
    body: schema,
    response: "Réglages mis à jour",
  },
});
