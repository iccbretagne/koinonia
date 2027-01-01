import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  POST: {
    summary: "Entrer en tant que… (instance de démonstration)",
    description:
      "Désactivée hors de l'instance de démo (404, `KOINONIA_DEMO`). Ouvre une session de 12 h pour l'un des comptes fictifs de la démo (`prisma/fixtures/demo.ts`, domaine `demo.invalid` seulement, jamais un Super Admin) et pose le cookie de session.",
    access: "public",
    body: { contentType: "application/x-www-form-urlencoded", description: "`profile` : clé d'un profil de la démo" },
    status: 302,
    response: "Redirection vers `/`, qui choisit l'écran d'arrivée du compte",
  },
});
