import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  POST: {
    summary: "Afficher un code de connexion rapide à la caisse",
    description:
      "L'ordinateur de la caisse, déjà connecté, demande un code (ADR-0037) : la réponse donne l'adresse à mettre dans le QR, et un cookie réservé à ces routes garde le secret de l'ordinateur. Valable 2 minutes, à usage unique. Le téléphone qui lit le QR confirme, puis l'ordinateur ouvre une session au nom de ce vendeur.",
    access: "bookshop:sell",
    accessNote: "dans l'église courante (équipe librairie comprise) ; refusé pendant la reprise d'eLib",
    status: 201,
    response: "`{ path, expiresAt }` + cookie `koinonia-quick-login`",
  },
  GET: {
    summary: "État du code de connexion rapide",
    description: "Lu par l'ordinateur de la caisse avec son cookie, toutes les 2 s. Sans cookie, secret faux, code consommé ou passé : « expired ».",
    access: "bookshop:sell",
    accessNote: "dans l'église courante",
    response: '`{ status: "pending" | "approved" | "expired" }`',
  },
});
