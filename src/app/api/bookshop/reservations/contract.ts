import { defineContract } from "@/lib/openapi/contract";
import { reservationInputSchema, reservationQuerySchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Réservations de la librairie",
    description: "Ouvertes (en attente, disponibles) et closes depuis 30 jours, ou filtrées par `status`. Chaque ligne indique si le stock la couvre (`inStock`) ; une réservation ne bloque aucun stock.",
    access: "bookshop:sell",
    accessNote: "dans l'église courante (équipe librairie comprise)",
    query: reservationQuerySchema,
    response: "Tableau de réservations",
  },
  POST: {
    summary: "Réservation au comptoir",
    description: "Nom, email ou téléphone, livres actifs du catalogue (20 au plus). Journalisée sans le nom du client.",
    access: "bookshop:sell",
    accessNote: "dans l'église courante",
    body: reservationInputSchema,
    status: 201,
    response: "`{ id }`",
  },
});
