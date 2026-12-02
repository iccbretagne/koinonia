import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { packInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  PUT: {
    summary: "Composition d'un pack",
    description: "Remplace la composition : des livres de la même église, qui ne sont pas des packs, chacun une fois. Journalisée.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église du pack",
    params: z.object({ id: z.string() }),
    body: packInputSchema,
    response: "Pack mis à jour",
  },
});
