import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { bookUpdateSchema } from "@/modules/bookshop/schemas";

const params = z.object({ id: z.string() });

export const contract = defineContract({
  GET: {
    summary: "Fiche d'un livre de la librairie",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église du livre",
    params,
    response: "Livre, composition du pack comprise",
  },
  PATCH: {
    summary: "Modification ou retrait d'un livre",
    description: "`active: false` retire le livre du catalogue sans effacer son historique. Un pack se vide avant de redevenir un livre ; un livre contenu dans un pack ne devient pas un pack (409). Journalisée avec les valeurs avant et après.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église du livre",
    params,
    body: bookUpdateSchema,
    response: "Livre modifié",
  },
});
