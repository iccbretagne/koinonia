import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { publicReservationSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  POST: {
    summary: "Réservation depuis la vitrine publique",
    description: "Sans connexion. Turnstile (400 si la vérification échoue), 5 réservations par heure et par IP, consentement obligatoire (daté), email obligatoire, livres actifs. Vitrine coupée ou église inconnue : 404. L'équipe est prévenue sans le nom du client ; le client reçoit un accusé.",
    access: "public",
    params: z.object({ churchSlug: z.string() }),
    body: publicReservationSchema,
    status: 201,
    response: "`{ ok: true }`",
  },
});
