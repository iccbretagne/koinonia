import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Détail d'une session de caisse",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église de la session",
    params: z.object({ id: z.string() }),
    response: "`{ session, sales }`",
  },
});
