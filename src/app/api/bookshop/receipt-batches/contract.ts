import { defineContract } from "@/lib/openapi/contract";
import { receiptBatchInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Lots de réception et réceptions sans lot",
    description: "Lots les plus récents d'abord (200 au plus), avec leurs livres et quantités ; puis les réceptions faites à l'unité ou au scanner, hors de tout lot.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    response: "`{ batches, loose }`",
  },
  POST: {
    summary: "Nouveau lot de réception",
    description:
      "Une origine non archivée, une date, un nom, des livres distincts (pas de pack, 200 au plus) avec quantité et coût facultatif, une note et l'identifiant ou le lien https de la pièce Metanoia. Les réceptions sont créées ensemble ; la part due à l'origine est figée. Livres et quantités ne se modifient plus : une erreur se corrige par un ajustement. Journalisé.",
    access: "bookshop:sell",
    accessNote: "ou équipe Librairie (ou `bookshop:manage`), dans l'église courante",
    body: receiptBatchInputSchema,
    status: 201,
    response: "Lot créé",
  },
});
