import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const welcomeQuerySchema = z.object({
  churchId: z.string().min(1),
  eventId: z.string().optional(),
});

export const contract = defineContract({
  GET: {
    summary: "Accueil du dimanche",
    description:
      "Événements du jour (heure de Paris) dont un compte rendu est attendu, comptage de la section Intégration du compte rendu de l'événement choisi (par défaut le seul, ou le dernier commencé), " +
      "et formulaires du jour : dossiers envoyés et formulaires non envoyés, anonymes (étape d'arrêt seulement). Spec 100.",
    access: "integration:manage",
    accessNote: "ou équipe Intégration ou MSDP de l'église (fonction de département) ; sinon 404",
    query: welcomeQuerySchema,
    response: "`{ events, eventId, counts, canCount, forms }`",
  },
});
