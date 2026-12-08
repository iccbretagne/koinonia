import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { draftAnswersSchema, FORM_STEPS } from "@/modules/integration/schemas";

export const updateDraftSchema = z.object({
  step: z.number().int().min(1).max(FORM_STEPS),
  answers: draftAnswersSchema,
});

export const contract = defineContract({
  PATCH: {
    summary: "Enregistrement d'une étape du formulaire d'accueil",
    description:
      "Le secret du brouillon est passé dans l'en-tête `X-Draft-Secret`. L'étape ne revient jamais en arrière ; les réponses ne contiennent jamais l'appel au salut (refusé par le schéma). " +
      "Brouillon inconnu, secret faux ou formulaire déjà envoyé : 404. Limité à 60 appels par minute et par IP.",
    access: "public",
    body: updateDraftSchema,
    response: "`{ ok: true }`",
  },
});
