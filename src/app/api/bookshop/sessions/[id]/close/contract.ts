import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { sessionCloseSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  POST: {
    summary: "Clôture d'une session de caisse",
    description: "Espèces comptées ; l'écart avec les espèces attendues (fond + règlements en espèces) est enregistré et exige un motif (400 sinon). Session ouverte seulement (409). Journalisée.",
    access: "bookshop:sell",
    accessNote: "ou équipe Librairie (ou `bookshop:manage`), dans l'église de la session",
    params: z.object({ id: z.string() }),
    body: sessionCloseSchema,
    response: "Session clôturée",
  },
});
