import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { receiptInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Réceptions de stock",
    description: "Les plus récentes d'abord, 200 au plus ; `bookId` restreint à un livre.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    query: z.object({ bookId: z.string().optional() }),
    response: "`{ receipts }`",
  },
  POST: {
    summary: "Nouvelle réception de stock",
    description: "Livre (pas un pack) et origine non archivée de l'église. La part due à l'origine est figée à la réception. Une réception ne se modifie ni ne se supprime : une erreur se corrige par un ajustement. Journalisée.",
    access: "bookshop:sell",
    accessNote: "ou équipe Librairie (ou `bookshop:manage`), dans l'église courante",
    body: receiptInputSchema,
    status: 201,
    response: "Réception créée",
  },
});
