import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  POST: {
    summary: "Prendre un panier à la caisse",
    description: "Prise conditionnelle : une seule caisse le charge. Déjà pris ou envoyé depuis plus de 24 h : 409.",
    access: "bookshop:sell",
    accessNote: "dans l'église du panier",
    params: z.object({ id: z.string() }),
    response: "`{ lines: [{ bookId, quantity }], buyer: { gender, age, star } }`",
  },
});
