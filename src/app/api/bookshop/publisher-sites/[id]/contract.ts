import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { publisherSiteUpdateSchema } from "@/modules/bookshop/schemas";

const params = z.object({ id: z.string() });

export const contract = defineContract({
  PATCH: {
    summary: "Modification d'une boutique d'éditeur",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église de la boutique",
    params,
    body: publisherSiteUpdateSchema,
    response: "Boutique modifiée",
  },
  DELETE: {
    summary: "Suppression d'une boutique d'éditeur",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église de la boutique",
    params,
    response: "`{ deleted: true }`",
  },
});
