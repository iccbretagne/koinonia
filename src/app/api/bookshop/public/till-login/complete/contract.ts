import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  POST: {
    summary: "Ouvrir la caisse sur le poste enregistré",
    description:
      "Code confirmé par le téléphone d'un vendeur : consommé une seule fois, venu de ce poste et de son église, droit de vendre revérifié ; le poste reçoit une session de 12 h au nom du vendeur et revient à la caisse. Sinon 409 ; poste inconnu ou retiré : 404.",
    access: "public",
    accessNote: "sans session ; poste de caisse enregistré et cookie du code",
    response: "`{ redirect }` + cookie de session",
  },
});
