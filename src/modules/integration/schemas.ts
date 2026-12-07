import { z } from "zod";
import { ageBandLabel } from "@/lib/age-bands";

/** Tranches d'âge du dossier d'accueil, avec leurs libellés communs à Koinonia (`@/lib/age-bands`). */
export const AGE_RANGES = ["YOUTH", "YOUNG_ADULT", "ADULT", "SENIOR"] as const;
export type AgeRange = (typeof AGE_RANGES)[number];
export const AGE_RANGE_LABELS: Record<AgeRange, string> = {
  YOUTH: ageBandLabel("under18"),
  YOUNG_ADULT: ageBandLabel("youngAdult"),
  ADULT: ageBandLabel("adult"),
  SENIOR: ageBandLabel("senior"),
};

/**
 * Schémas purs du module (zod seul), importables par les contrats d'API (ADR-0023) sans tirer
 * Prisma ni NextAuth.
 */

/**
 * Consentement au contact du formulaire public. Absent du body ⇒ `NOW` : tout appelant
 * antérieur à la spec 051 garde le comportement d'avant.
 */
export const contactConsentSchema = z.enum(["NOW", "LATER"]).default("NOW");

/**
 * Intention exprimée sur le formulaire public (spec 094), seulement si l'église active le choix.
 * Valeurs de l'URL du portail : `?intention=discover|accompany|family`.
 */
export const INTENTION_VALUES = ["DISCOVER", "ACCOMPANY", "JOIN_FAMILY"] as const;
export const intentionSchema = z.enum(INTENTION_VALUES);
export type ContactIntention = z.infer<typeof intentionSchema>;

/** Intentions sans famille obligatoire : ni adresse, ni géocodage, ni famille suggérée. */
export function isFamilylessIntention(intention: string | null | undefined): boolean {
  return intention === "DISCOVER" || intention === "ACCOMPANY";
}

/** Texte d'information sur les données : texte simple (jamais de HTML), borné. */
export const PRIVACY_NOTICE_MAX = 4000;

/** Motifs d'abandon (liste fixe, spec 051 — amendement de recette). */
export const ABANDON_REASON_CODES = [
  "UNKNOWN_NUMBER",
  "UNREACHABLE",
  "NO_LONGER_INTERESTED",
  "OTHER_CHURCH",
  "MOVED",
  "DUPLICATE",
  "OTHER",
] as const;

/** Actions sur un dossier d'accueil (`PATCH /api/integration/requests/[id]`). */
export const familyPatchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("assign"),
    assignedFamilyId: z.number().int(),
    assignedFamilyName: z.string().min(1),
    assignedBergerId: z.string().min(1),
  }),
  z.object({ action: z.literal("contact") }),
  z.object({ action: z.literal("whatsapp") }),
  z.object({ action: z.literal("integrate") }),
  // Fin d'un accompagnement sans famille (intentions DISCOVER/ACCOMPANY, spec 094)
  z.object({ action: z.literal("complete") }),
  z.object({
    action: z.literal("abandon"),
    abandonReasonCode: z.enum(ABANDON_REASON_CODES),
    // Commentaire libre, facultatif — le motif qualifié est `abandonReasonCode`.
    abandonReason: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal("note"),
    notes: z.string().max(10000),
  }),
  z.object({
    action: z.literal("reopen"),
    // resume : retrouve l'état d'avant l'abandon ; restart : repart de zéro (spec 051)
    mode: z.enum(["resume", "restart"]).default("resume"),
  }),
  z.object({
    action: z.literal("wait"),
    waitingKind: z.enum(["RECONTACT", "MISSION"]),
    note: z.string().max(1000).optional(),
  }),
  z.object({ action: z.literal("resume") }),
  z.object({
    action: z.literal("handback"),
    // Renvoi à l'équipe intégration par le berger : la raison est obligatoire.
    reason: z.string().trim().min(1).max(500),
  }),
  z.object({
    action: z.literal("relance"),
    note: z.string().max(1000).optional(),
  }),
  z.object({
    action: z.literal("edit"),
    firstName:    z.string().min(1).max(100).optional(),
    lastName:     z.string().min(1).max(100).optional(),
    phone:        z.string().min(1).max(30).optional(),
    email:        z.email().optional().or(z.literal("")).optional(),
    address:      z.string().max(500).optional().or(z.literal("")).optional(),
    ageRange:     z.enum(AGE_RANGES).optional(),
    churchStatus: z.enum(["VISITOR", "REGULAR", "ENGAGED"]).optional(),
  }),
]);

/** Guide du conseiller (spec 094) : document, lecture, recherche, structure de départ. */
export * from "./guide-schemas";

