import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  POST: {
    summary: "Ouvrir la session du vendeur à la caisse",
    description:
      "Appelé par l'ordinateur de la caisse quand le code est confirmé : consomme le code (une seule fois, avec le secret du cookie), remplace la session de l'ordinateur par une session de 12 h au nom du vendeur qui a confirmé, et ramène à la caisse. Non confirmé, expiré, déjà consommé ou vendeur sans accès à la caisse : 409.",
    access: "bookshop:sell",
    accessNote: "dans l'église courante, pour le compte de l'ordinateur comme pour celui du vendeur",
    response: "`{ redirect }` + nouveau cookie de session",
  },
});
