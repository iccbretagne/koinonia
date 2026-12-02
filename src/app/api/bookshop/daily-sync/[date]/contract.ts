import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { dailySyncSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  PUT: {
    summary: "Lien Metanoia d'une journée",
    description: "Référence et adresse (https) de la vente du jour dans Metanoia, avec une note ; tout vide supprime le lien. Journalisé.",
    access: "bookshop:treasury",
    accessNote: "dans l'église courante",
    params: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
    body: dailySyncSchema,
    response: "`{ ok: true }`",
  },
});
