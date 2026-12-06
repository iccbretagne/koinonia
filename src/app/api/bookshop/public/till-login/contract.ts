import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  POST: {
    summary: "Afficher un code de connexion sur un poste de caisse enregistré",
    description:
      "Lien de démarrage `/caisse` (ADR-0037) : sans session, seul un poste enregistré (cookie `koinonia-till`, poste actif) obtient un code de connexion rapide de 2 minutes. Poste inconnu ou retiré : 404. Débit limité par adresse.",
    access: "public",
    accessNote: "sans session ; poste de caisse enregistré",
    status: 201,
    response: "`{ path, expiresAt, till }` + cookie `koinonia-quick-login`",
  },
  GET: {
    summary: "État du code affiché par le poste de caisse",
    description: "Lu toutes les 2 s avec le cookie du code. Sans cookie ou code passé : « expired ».",
    access: "public",
    accessNote: "sans session",
    response: '`{ status: "pending" | "approved" | "expired" }`',
  },
});
