import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  POST: {
    summary: "Validation de la journée de caisse",
    description: "Une session clôturée passe à « validée » (409 sinon). Journalisée.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église de la session",
    params: z.object({ id: z.string() }),
    response: "Session validée",
  },
});
