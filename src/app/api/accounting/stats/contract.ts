import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Statistiques comptables",
    access: "accounting:stats",
    query: z.object({
      churchId: z.string(),
      period: z.enum(["month", "quarter", "year", "custom"]).optional().describe("Défaut year"),
      offset: z
        .number()
        .int()
        .max(0)
        .optional()
        .describe("Périodes calendaires : 0 = en cours (jusqu'à aujourd'hui), -1 = précédente… (10 ans au plus)"),
      from: z.string().optional().describe("period=custom : premier jour, AAAA-MM-JJ"),
      to: z.string().optional().describe("period=custom : dernier jour inclus, AAAA-MM-JJ (5 ans au plus)"),
    }),
    response: "Montants de la période par statut, type et département ; tendance mensuelle (6 à 24 mois) ; paiements en retard",
    description:
      "Une période passée est bornée à sa fin ; la période en cours s'arrête à aujourd'hui. La tendance couvre les mois de la période, complétée par les mois d'avant jusqu'à 6 mois. Église déléguée : droit relu par requireAccountingAccess.",
  },
});
