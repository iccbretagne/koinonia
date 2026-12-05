import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  DELETE: {
    summary: "Suppression d'un mouvement de caisse de la librairie",
    description: "Suppression logique, journalisée. Remise reprise par la trésorerie : son mois doit être ouvert (409 sinon).",
    access: "bookshop:treasury",
    accessNote: "dans l'église du mouvement",
    params: z.object({ id: z.string() }),
    response: "`{ ok: true }`",
  },
});
