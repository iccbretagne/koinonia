import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Image d'un portail publié",
    description: "Servie seulement si la version publiée du portail à cette adresse montre l'image (blocs masqués exclus) ; sinon 404. Débit limité.",
    query: z.object({ w: z.coerce.number().int().optional().describe("Largeur voulue : 640, 1280 ou 2400 (variante la plus proche par le haut)") }),
    access: "public",
    response: "Image WebP",
    responseType: "image/webp",
  },
});
