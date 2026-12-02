import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { bookInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Catalogue de la librairie",
    description: "Recherche sur le titre, l'auteur, l'éditeur et le code ; 2 000 livres au plus, par titre.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    query: z.object({ q: z.string().optional(), active: z.enum(["0", "1", "true", "false"]).optional(), category: z.string().optional() }),
    response: "`{ books }`",
  },
  POST: {
    summary: "Nouveau livre ou pack",
    description: "Code (ISBN, EAN ou interne) unique dans l'église s'il est renseigné (409 sinon). Journalisé.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église courante",
    body: bookInputSchema,
    status: 201,
    response: "Livre créé",
  },
});
