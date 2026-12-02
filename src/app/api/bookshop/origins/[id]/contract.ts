import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { originUpdateSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  PATCH: {
    summary: "Modification ou archivage d'une origine de stock",
    description: "Changer la part reversée ne modifie pas les réceptions passées (part figée à la réception). Une origine archivée ne reçoit plus de réception. Journalisée.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église de l'origine",
    params: z.object({ id: z.string() }),
    body: originUpdateSchema,
    response: "Origine modifiée",
  },
});
