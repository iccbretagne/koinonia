import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { adjustmentReviewSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  PATCH: {
    summary: "Relecture d'un ajustement de stock",
    description: "`apply` le fait compter (409 s'il rendrait le stock négatif), `reject` l'écarte ; note facultative. Seulement un ajustement en attente (409 sinon). Journalisée.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église de l'ajustement",
    params: z.object({ id: z.string() }),
    body: adjustmentReviewSchema,
    response: "Ajustement relu",
  },
});
