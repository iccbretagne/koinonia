import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const testPurgeSchema = z.object({
  /** Empreinte rendue par l'aperçu : différente ⇒ 409, rien n'est supprimé. */
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
  /** Nom court de l'événement, recopié par la personne. */
  confirmText: z.string().trim().min(1).max(80),
});

export const contract = defineContract({
  GET: {
    summary: "Aperçu de la purge des réservations de test",
    description:
      "Ne modifie rien. Nombres de réservations, participants, options réservées et remises, paiements (total confirmé), passages (dont équipe), ventes sur place (total) ; compteurs remis à zéro ; réservations (référence, contact, participants) ; texte à recopier (nom court) et empreinte de l'état. `purgeable: false` avec une raison pour un événement clôturé ou sans rien à purger (spec 099).",
    access: "session",
    accessNote: "organisateur de l'événement (`ticketing:manage` est organisateur implicite)",
    response: "Aperçu",
  },
  POST: {
    summary: "Purge des réservations de test",
    description:
      "Supprime en une transaction toutes les réservations de l'événement et leurs participants, options, paiements, passages et ventes sur place, remet la numérotation à 1 et les alertes de jauge à zéro. Paramétrage, équipe, site et visuel du billet conservés. 400 si le texte recopié ne correspond pas ; 409 si l'état a changé depuis l'aperçu ou si l'événement est clôturé. Journalisée (nombres seulement). Les écrans de terrain refusent ensuite toute opération datée d'avant (spec 099).",
    access: "session",
    accessNote: "organisateur de l'événement (`ticketing:manage` est organisateur implicite)",
    body: testPurgeSchema,
    response: "`{ counts }`",
  },
});
