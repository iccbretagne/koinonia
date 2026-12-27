import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const updateSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.email().nullable().optional(),
  role: z.enum(["PASTEUR", "ASSISTANT_PASTEUR", "BERGER"]).optional(),
  userId: z.string().nullable().optional(),
});

export const contract = defineContract({
  PATCH: {
    summary: "Modification d'un profil pastoral",
    description:
      "Journalisé. Changer le compte ou l'email d'un profil qui supervise une autre église est réservé à `church:manage` (403).",
    access: "church:settings",
    body: updateSchema,
    response: "Profil mis à jour",
  },
  DELETE: {
    summary: "Suppression d'un profil pastoral",
    description: "Refusée (400) tant que le profil a des entrées d'agenda ; réservée à `church:manage` (403) s'il supervise une autre église. Journalisé.",
    access: "church:settings",
    response: "`{ success: true }`",
  },
});
