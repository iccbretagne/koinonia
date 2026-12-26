import { z } from "zod";
import { ageBandLabel } from "@/lib/age-bands";

/**
 * Schémas purs du module (sans Prisma ni NextAuth), importables par les contrats d'API
 * (ADR-0023) et les formulaires.
 */

/**
 * Tranches d'âge de la demande de rendez-vous pastoral : les quatre tranches communes à Koinonia
 * (`@/lib/age-bands`, décision du 2026-12-06), libellé complet. La tranche est recopiée telle
 * quelle dans le message de la demande : les demandes plus anciennes gardent leur texte
 * (« 21-30 ans »…).
 */
export const CARE_AGE_RANGES = [ageBandLabel("under18"), ageBandLabel("youngAdult"), ageBandLabel("adult"), ageBandLabel("senior")] as const;

// ─── Carnet d'entretiens pastoraux (spec 105, ADR-0039) ──────────────────────

export const PASTORAL_NOTE_KINDS = ["RENDEZ_VOUS", "APPEL", "VISITE", "AUTRE"] as const;
export type PastoralNoteKindValue = (typeof PASTORAL_NOTE_KINDS)[number];

export const PASTORAL_NOTE_KIND_LABELS: Record<PastoralNoteKindValue, string> = {
  RENDEZ_VOUS: "Rendez-vous",
  APPEL: "Appel",
  VISITE: "Visite",
  AUTRE: "Autre",
};

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date au format AAAA-MM-JJ");

export const notebookContactCreateSchema = z
  .object({
    churchId: z.string().min(1),
    name: z.string().trim().max(200).optional(),
    source: z
      .object({ kind: z.enum(["APPOINTMENT", "FOLLOWUP"]), id: z.string().min(1) })
      .optional(),
  })
  .refine((v) => !!v.name || !!v.source, { message: "Nom ou accompagnement requis" });
export type NotebookContactInput = z.infer<typeof notebookContactCreateSchema>;

export const notebookContactRenameSchema = z.object({ name: z.string().trim().min(1).max(200) });

export const notebookNoteSchema = z.object({
  heldOn: isoDay,
  kind: z.enum(PASTORAL_NOTE_KINDS),
  body: z.string().trim().min(1, "Compte rendu requis").max(20000),
  prayer: z
    .string()
    .trim()
    .max(5000)
    .optional()
    .transform((v) => v || undefined),
});
export type NotebookNoteInput = z.infer<typeof notebookNoteSchema>;

export const notebookTransmitSchema = z.object({
  noteIds: z.array(z.string().min(1)).min(1).max(200),
  recipientUserId: z.string().min(1),
});

export const notebookExportSchema = z
  .object({
    churchId: z.string().min(1),
    contactIds: z.array(z.string().min(1)).min(1).max(200),
    from: isoDay.optional(),
    to: isoDay.optional(),
    format: z.enum(["pdf", "zip"]).default("pdf"),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { message: "Période invalide" });
export type NotebookExportInput = z.infer<typeof notebookExportSchema>;
