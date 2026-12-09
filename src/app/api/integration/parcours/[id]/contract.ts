import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const patchSchema = z.object({
  notes: z.string().max(10000).nullable(),
});

export const contract = defineContract({
  GET: {
    summary: "Détail d'un dossier de parcours",
    access: "integration:manage",
    accessNote: "dans l'église du dossier ; ou équipe Intégration/MSDP ; refusé à un berger/co-berger au périmètre restreint",
    response: "Dossier avec sa demande source et le suivi MSDP éventuel",
  },
  PATCH: {
    summary: "Notes d'un dossier de suivi",
    description: "Les jalons se cochent par `PUT …/progress` (spec 102). Journalisé.",
    access: "integration:manage",
    accessNote: "ou équipe Intégration/MSDP ; refusé à un berger/co-berger au périmètre restreint",
    body: patchSchema,
    response: "Dossier mis à jour",
  },
  DELETE: {
    summary: "Suppression d'un dossier de parcours",
    description: "Journalisé.",
    access: "integration:manage",
    accessNote: "ou équipe Intégration/MSDP ; refusé à un berger/co-berger au périmètre restreint",
    response: "`{ id }`",
  },
});
