import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { adjustmentInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Ajustements de stock",
    description: "Les plus récents d'abord, 200 au plus ; `status` filtre (`PENDING` = à relire).",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    query: z.object({ status: z.enum(["PENDING", "APPLIED", "REJECTED"]).optional() }),
    response: "`{ adjustments }`",
  },
  POST: {
    summary: "Déclaration d'un ajustement de stock",
    description: "Motif obligatoire (casse, perte, don, inventaire, correction). Appliqué d'office pour un responsable (`bookshop:manage`) ; sinon en attente de relecture et sans effet sur le stock. Un ajustement appliqué ne peut pas rendre le stock (livre, origine) négatif (409). Journalisé.",
    access: "bookshop:sell",
    accessNote: "ou équipe Librairie (ou `bookshop:manage`), dans l'église courante",
    body: adjustmentInputSchema,
    status: 201,
    response: "Ajustement créé (`status` APPLIED ou PENDING)",
  },
});
