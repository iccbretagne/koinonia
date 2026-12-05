import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { reservationUpdateSchema } from "@/modules/bookshop/schemas";

const params = z.object({ id: z.string() });

export const contract = defineContract({
  GET: {
    summary: "Détail d'une réservation",
    description: "Lignes, contact et couverture par le stock — sert aussi à charger le panier de la caisse à la remise.",
    access: "bookshop:sell",
    accessNote: "dans l'église de la réservation",
    params,
    response: "Réservation",
  },
  PATCH: {
    summary: "Mise à jour d'une réservation",
    description: "En attente ⇄ disponible (le client est prévenu par email s'il en a donné un), annulation, note. Réservation close (remise ou annulée) : 409. La remise passe par la vente (`reservationId`).",
    access: "bookshop:sell",
    accessNote: "dans l'église de la réservation",
    params,
    body: reservationUpdateSchema,
    response: "Réservation",
  },
});
