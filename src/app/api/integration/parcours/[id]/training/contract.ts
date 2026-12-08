import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

/** Formations (dans l'ordre) et assiduité d'un parcours (spec 100) : `true` coche et date, `false` décoche. */
export const trainingSchema = z
  .object({
    pcnc001: z.boolean().optional(),
    pcnc101: z.boolean().optional(),
    pcnc201: z.boolean().optional(),
    rtt: z.boolean().optional(),
    assiduous: z.boolean().optional(),
  })
  .refine((b) => Object.values(b).some((v) => v !== undefined), { message: "Rien à modifier" });

export const contract = defineContract({
  PATCH: {
    summary: "Formations et assiduité d'un parcours",
    description:
      "Coche ou décoche PCNC 001 « Bienvenue dans le royaume », 101, 201, RTT et la case « Assidu » (observation, sans pointage). " +
      "Cocher date à maintenant ; décocher efface la date. Journalisé.",
    access: "integration:manage",
    accessNote: "dans l'église du parcours ; ou pôle formation, équipe MSDP, référent MSDP en charge de la personne",
    body: trainingSchema,
    response: "Formations et assiduité du parcours",
  },
});
