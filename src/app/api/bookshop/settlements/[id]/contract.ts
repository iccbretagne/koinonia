import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  DELETE: {
    summary: "Suppression d'un reversement",
    description: "Suppression logique, journalisée. Reversement repris par la trésorerie : son mois doit être ouvert (409 sinon).",
    access: "bookshop:treasury",
    accessNote: "dans l'église du reversement",
    params: z.object({ id: z.string() }),
    response: "`{ ok: true }`",
  },
});
