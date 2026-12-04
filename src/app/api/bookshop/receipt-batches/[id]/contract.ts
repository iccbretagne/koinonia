import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { receiptBatchUpdateSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  PATCH: {
    summary: "Compléter un lot de réception",
    description: "Remplace le nom, la note et l'identifiant ou le lien https Metanoia du lot. Ses livres et quantités ne changent pas. L'église qui fait foi est celle du lot. Journalisé (avant/après).",
    access: "bookshop:sell",
    accessNote: "ou équipe Librairie (ou `bookshop:manage`), dans l'église du lot",
    params: z.object({ id: z.string() }),
    body: receiptBatchUpdateSchema,
    response: "Lot mis à jour",
  },
});
