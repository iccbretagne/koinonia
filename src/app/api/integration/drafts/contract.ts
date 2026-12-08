import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const createDraftSchema = z.object({ churchId: z.string().min(1) });

export const contract = defineContract({
  POST: {
    summary: "Ouverture d'un formulaire d'accueil en cours (brouillon)",
    description:
      "Formulaire public par étapes (spec 100), enregistré à chaque étape à l'état « non envoyé ». Renvoie l'identifiant du brouillon et un secret que seul le navigateur détient (empreinte SHA-256 en base). " +
      "Rattaché à l'événement du jour dont un compte rendu est attendu, s'il y en a un. Limité à 10 appels par minute et par IP.",
    access: "public",
    body: createDraftSchema,
    status: 201,
    response: "`{ id, secret }`",
  },
});
