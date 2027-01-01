import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  POST: {
    summary: "Voir en tant que… / revenir à mon compte (instance de démonstration)",
    description:
      "Désactivée hors de l'instance de démo (404, `KOINONIA_DEMO`). Réservée à une personne déjà connectée (Google) opérateur de démo (Super Admin d'office, ou compte désigné par un Super Admin sur l'instance de démo) : ouvre l'un des comptes fictifs de la démo (`prisma/fixtures/demo.ts`, domaine `demo.invalid` seulement, jamais un Super Admin) pour 12 h au plus, en gardant sa propre session de côté, ou la lui rend (`action=return`). 403 sinon.",
    access: "session",
    body: {
      contentType: "application/x-www-form-urlencoded",
      description: "`profile` : clé d'un profil de la démo ; ou `action=return` pour revenir à son compte",
    },
    status: 302,
    response: "Redirection vers `/`, qui choisit l'écran d'arrivée du compte",
  },
});
