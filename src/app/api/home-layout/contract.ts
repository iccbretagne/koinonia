import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { Role } from "@/generated/prisma/enums";

const BLOCKS = ["service", "departments", "people", "events", "communication", "finances", "shared", "admin", "platform"] as const;

export const putSchema = z.object({
  /** Modèle d'un rôle ; absent : le réglage de l'appelant. */
  role: z.nativeEnum(Role).optional(),
  order: z.array(z.enum(BLOCKS)).max(BLOCKS.length),
  hidden: z.array(z.enum(BLOCKS)).max(BLOCKS.length),
});

export const contract = defineContract({
  PUT: {
    summary: "Ordre et blocs masqués de l'Accueil 2.0",
    description: "Sans `role`, le réglage de l'appelant dans l'église courante ; avec `role`, le modèle de ce rôle. Présentation seule : aucun écran n'est retiré du menu (spec 108).",
    access: "session",
    accessNote: "membre de l'église courante ; `church:settings` pour le modèle d'un rôle",
    body: putSchema,
    response: "{ ok: true }",
  },
  DELETE: {
    summary: "Revenir au modèle de ses rôles",
    access: "session",
    accessNote: "réglage de l'appelant dans l'église courante",
    response: "{ ok: true }",
  },
});
