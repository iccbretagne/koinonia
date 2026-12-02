import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { saleInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Ventes et avoirs",
    description: "Les 300 plus récents ; `sessionId` restreint à une session.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    query: z.object({ sessionId: z.string().optional() }),
    response: "`{ sales }`",
  },
  POST: {
    summary: "Enregistrement d'une vente",
    description: "Dans la session ouverte (409 sinon), vendeur = compte connecté. Livres ou packs actifs ; la somme des règlements doit faire le total au centime (400). Chaque exemplaire est pris dans les origines par priorité puis réceptions les plus anciennes, sous verrou ; stock insuffisant : 409. Une vente renvoyée avec le même `idempotencyKey` n'est enregistrée qu'une fois (la vente existante est rendue). Immuable ; journalisée.",
    access: "bookshop:sell",
    accessNote: "ou équipe Librairie (ou `bookshop:manage`), dans l'église courante",
    body: saleInputSchema,
    status: 201,
    response: "Vente enregistrée",
  },
});
