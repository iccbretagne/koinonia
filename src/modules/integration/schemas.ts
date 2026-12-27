import { z } from "zod";
import { ageBandLabel } from "@/lib/age-bands";
import { requiredPhoneSchema } from "@/lib/phone";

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
export const INTENTION_VALUES = ["DISCOVER", "ACCOMPANY", "JOIN_FAMILY", "OTHER"] as const;
export const intentionSchema = z.enum(INTENTION_VALUES);
export type ContactIntention = z.infer<typeof intentionSchema>;

/** Intentions sans famille obligatoire : ni adresse, ni géocodage, ni famille suggérée. */
export function isFamilylessIntention(intention: string | null | undefined): boolean {
  return intention === "DISCOVER" || intention === "ACCOMPANY" || intention === "OTHER";
}

/** Libellés des souhaits du formulaire (spec 100), sans jargon pour une personne qui arrive. */
export const INTENTION_LABELS: Record<(typeof INTENTION_VALUES)[number], string> = {
  DISCOVER: "Découvrir l'église",
  ACCOMPANY: "Être accompagné·e",
  JOIN_FAMILY: "Rencontrer des membres près de chez moi",
  OTHER: "Autre chose",
};

/**
 * Pistes ouvertes par les réponses du formulaire (spec 100) : la piste MSDP suit l'appel au
 * salut ; la piste Intégration est ouverte sauf pour un nouveau converti qui n'en est pas à sa
 * première venue (déjà connu de l'église). `firstVisit` absent (ancien formulaire) = ouverte.
 */
export function openTracks(input: { firstVisit?: boolean | null; salvationCall: boolean }): {
  integration: boolean;
  msdp: boolean;
} {
  return {
    integration: !(input.salvationCall && input.firstVisit === false),
    msdp: input.salvationCall,
  };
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
  // Étape « familles de disciples et d'impact comprises » (spec 100) : horodatage, sans statut.
  z.object({ action: z.literal("explain"), done: z.boolean().default(true) }),
  z.object({ action: z.literal("whatsapp") }),
  // Ouvre la piste Intégration d'un nouveau converti déjà connu (spec 100), par l'équipe.
  z.object({ action: z.literal("openTrack") }),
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
    phone:        requiredPhoneSchema(30).optional(),
    email:        z.email().optional().or(z.literal("")).optional(),
    address:      z.string().max(500).optional().or(z.literal("")).optional(),
    ageRange:     z.enum(AGE_RANGES).optional(),
    churchStatus: z.enum(["VISITOR", "REGULAR", "ENGAGED"]).optional(),
  }),
]);

/**
 * Réponses d'un formulaire en cours (spec 100), enregistrées à chaque étape. **Jamais** l'appel au
 * salut : donnée religieuse, conservée seulement à l'envoi avec le consentement.
 */
export const draftAnswersSchema = z
  .object({
    firstName: z.string().max(100).optional(),
    lastName: z.string().max(100).optional(),
    ageRange: z.enum(AGE_RANGES).optional(),
    contactConsent: z.enum(["NOW", "LATER"]).optional(),
    phone: z.string().max(30).optional(),
    address: z.string().max(500).optional(),
    firstVisit: z.boolean().optional(),
    intention: z.enum(INTENTION_VALUES).optional(),
    intentionOther: z.string().max(300).optional(),
  })
  .strict();
export type DraftAnswers = z.infer<typeof draftAnswersSchema>;

/** Nombre d'étapes du formulaire public par étapes (spec 100). */
export const FORM_STEPS = 5;
export const FORM_STEP_LABELS = ["Identité", "Recontact", "Coordonnées", "Situation", "Récapitulatif"] as const;

/** Rubriques de la section Intégration du compte rendu (même liste que `REPORT_STAT_FIELDS.integration`). */
export const WELCOME_COUNT_KEYS = ["hommes", "femmes", "passage", "convertis", "voeux"] as const;
export type WelcomeCountKey = (typeof WELCOME_COUNT_KEYS)[number];

/** Guide du conseiller (spec 094) : document, lecture, recherche, structure de départ. */
export * from "./guide-schemas";


// ── Jalons du suivi des arrivants (spec 102) ─────────────────────────────────────────────────
// Règles pures, partagées par l'écran, les routes et les statistiques.

/** Équipes qui peuvent cocher un jalon, en plus de `integration:manage` (toujours autorisé). */
export const JOURNEY_EDITORS = ["INTEGRATION", "FORMATION", "MSDP", "REFERENT"] as const;
export type JourneyEditor = (typeof JOURNEY_EDITORS)[number];
export const JOURNEY_EDITOR_LABELS: Record<JourneyEditor, string> = {
  INTEGRATION: "Équipe d'intégration",
  FORMATION: "Pôle formation",
  MSDP: "Équipe MSDP",
  REFERENT: "Référent MSDP de la personne",
};

/** Lecture tolérante de la colonne JSON `editors`. */
export function readEditors(value: unknown): JourneyEditor[] {
  if (!Array.isArray(value)) return [];
  return JOURNEY_EDITORS.filter((e) => value.includes(e));
}

export interface JourneyStepDef {
  id: string;
  label: string;
  description: string | null;
}

/** Jalon actif tel que l'écran et les statistiques le lisent (étapes archivées exclues). */
export interface JourneyMilestoneDef {
  id: string;
  label: string;
  description: string | null;
  editors: JourneyEditor[];
  /** Jalon à étapes : atteint à partir de N étapes ; `null` = toutes. */
  minSteps: number | null;
  steps: JourneyStepDef[];
}

/** Avancement d'une personne : `key` = id de l'étape, ou du jalon s'il est simple. */
export interface JourneyProgressRow {
  key: string;
  reachedAt: string | Date;
}

export type MilestoneStatus = "none" | "partial" | "done";

export interface MilestoneState {
  status: MilestoneStatus;
  /** Étapes atteintes (0 ou 1 pour un jalon simple). */
  done: number;
  /** Étapes nécessaires pour atteindre le jalon (1 pour un jalon simple). */
  needed: number;
  /** Étapes actives (1 pour un jalon simple). */
  total: number;
  /** Date à laquelle le jalon a été atteint (la N-ième étape), sinon `null`. */
  reachedAt: Date | null;
}

const toDate = (d: string | Date) => (d instanceof Date ? d : new Date(d));

function reachedMap(rows: readonly JourneyProgressRow[]): Map<string, Date> {
  return new Map(rows.map((r) => [r.key, toDate(r.reachedAt)]));
}

/** État d'un jalon pour une personne : non commencé, en cours (étapes) ou atteint. */
export function milestoneState(m: JourneyMilestoneDef, rows: readonly JourneyProgressRow[]): MilestoneState {
  const reached = reachedMap(rows);
  if (m.steps.length === 0) {
    const at = reached.get(m.id) ?? null;
    return { status: at ? "done" : "none", done: at ? 1 : 0, needed: 1, total: 1, reachedAt: at };
  }
  const dates = m.steps.map((s) => reached.get(s.id)).filter((d): d is Date => !!d).sort((a, b) => a.getTime() - b.getTime());
  const total = m.steps.length;
  const needed = Math.min(Math.max(m.minSteps ?? total, 1), total);
  const done = dates.length;
  const status: MilestoneStatus = done >= needed ? "done" : done > 0 ? "partial" : "none";
  return { status, done, needed, total, reachedAt: status === "done" ? dates[needed - 1] : null };
}

/** Avancement global, de 0 à 1 : un jalon en cours compte pour sa part d'étapes nécessaires. */
export function journeyScore(milestones: readonly JourneyMilestoneDef[], rows: readonly JourneyProgressRow[]): number {
  if (milestones.length === 0) return 0;
  const sum = milestones.reduce((n, m) => {
    const s = milestoneState(m, rows);
    return n + Math.min(s.done / s.needed, 1);
  }, 0);
  return sum / milestones.length;
}

/** Libellé court d'un état, pour une pastille : « Formation 2/4 ». */
export function milestoneChipLabel(m: JourneyMilestoneDef, s: MilestoneState): string {
  return m.steps.length > 0 && s.status !== "done" ? `${m.label} ${s.done}/${s.needed}` : m.label;
}

/** Droit de cocher : `integration:manage`, ou l'une des équipes du jalon. */
export function canEditMilestone(m: Pick<JourneyMilestoneDef, "editors">, roles: { manage: boolean; teams: readonly JourneyEditor[] }): boolean {
  return roles.manage || m.editors.some((e) => roles.teams.includes(e));
}

/** Jeu proposé à une église qui n'a encore rien paramétré (identique à la reprise de la migration). */
export const DEFAULT_JOURNEY_MILESTONES: readonly {
  label: string;
  description: string | null;
  editors: JourneyEditor[];
  steps: { label: string; description: string | null }[];
}[] = [
  { label: "Famille", description: "Intégré dans une famille d'impact", editors: ["INTEGRATION"], steps: [] },
  {
    label: "Formation",
    description: null,
    editors: ["FORMATION", "MSDP", "REFERENT"],
    steps: [
      { label: "PCNC 001", description: "Bienvenue dans le royaume" },
      { label: "PCNC 101", description: null },
      { label: "PCNC 201", description: null },
      { label: "RTT", description: null },
    ],
  },
  {
    label: "Assiduité",
    description: "Vient régulièrement, on le voit au culte ou aux activités de l'église",
    editors: ["FORMATION", "MSDP", "REFERENT"],
    steps: [],
  },
  { label: "Service", description: "Serviteur actif (STAR)", editors: ["INTEGRATION"], steps: [] },
  { label: "Discipolat", description: "Suivi de discipolat", editors: ["INTEGRATION"], steps: [] },
];

const label = z.string().trim().min(1, "Libellé obligatoire").max(80);
const description = z.string().trim().max(300).nullish().transform((v) => v || null);

/** Paramétrage complet envoyé par l'écran (ordre = ordre d'affichage). */
export const journeyMilestonesSchema = z.object({
  churchId: z.string().min(1),
  milestones: z
    .array(
      z.object({
        id: z.string().min(1).optional(),
        label,
        description,
        editors: z.array(z.enum(JOURNEY_EDITORS)).max(JOURNEY_EDITORS.length),
        minSteps: z.number().int().min(1).max(50).nullable(),
        archived: z.boolean().default(false),
        steps: z
          .array(z.object({ id: z.string().min(1).optional(), label, description, archived: z.boolean().default(false) }))
          .max(30),
      })
    )
    .max(30),
});
export type JourneyMilestonesInput = z.infer<typeof journeyMilestonesSchema>;

/** Cocher (`reached: true`) ou décocher un jalon simple ou une étape. */
export const journeyProgressSchema = z.object({
  milestoneId: z.string().min(1),
  stepId: z.string().min(1).nullish(),
  reached: z.boolean(),
});

// ── Statistiques du suivi (spec 102) ─────────────────────────────────────────────────────────

export interface JourneyForStats {
  createdAt: string | Date;
  progress: readonly JourneyProgressRow[];
}

export interface MilestoneStat {
  id: string;
  label: string;
  done: number;
  partial: number;
  /** Délai médian (jours) entre l'ouverture du dossier et le jalon atteint. */
  medianDays: number | null;
  steps: { id: string; label: string; done: number }[];
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return Math.round(v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2);
}

/** Par jalon, dans l'ordre réglé : atteints, en cours, délai médian, détail des étapes. */
export function milestoneStats(milestones: readonly JourneyMilestoneDef[], journeys: readonly JourneyForStats[]): MilestoneStat[] {
  return milestones.map((m) => {
    let done = 0;
    let partial = 0;
    const delays: number[] = [];
    const stepDone = new Map(m.steps.map((s) => [s.id, 0]));
    for (const j of journeys) {
      const s = milestoneState(m, j.progress);
      if (s.status === "done") {
        done++;
        if (s.reachedAt) delays.push(Math.max(0, (s.reachedAt.getTime() - toDate(j.createdAt).getTime()) / 86_400_000));
      } else if (s.status === "partial") partial++;
      for (const r of j.progress) if (stepDone.has(r.key)) stepDone.set(r.key, stepDone.get(r.key)! + 1);
    }
    return {
      id: m.id,
      label: m.label,
      done,
      partial,
      medianDays: median(delays),
      steps: m.steps.map((s) => ({ id: s.id, label: s.label, done: stepDone.get(s.id) ?? 0 })),
    };
  });
}

export interface JourneyCohort {
  /** Mois d'ouverture du dossier, `AAAA-MM` (heure de Paris). */
  month: string;
  count: number;
  /** Personnes de la cohorte ayant atteint chaque jalon, dans l'ordre réglé. */
  done: number[];
}

const monthKey = (d: Date) =>
  new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit" }).format(d).slice(0, 7);

/** Cohortes par mois d'ouverture du dossier, les plus récentes d'abord. */
export function journeyCohorts(milestones: readonly JourneyMilestoneDef[], journeys: readonly JourneyForStats[], months = 6, now = new Date()): JourneyCohort[] {
  const keys: string[] = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 15);
    keys.push(monthKey(d));
  }
  const byMonth = new Map(keys.map((k) => [k, { month: k, count: 0, done: milestones.map(() => 0) }]));
  for (const j of journeys) {
    const c = byMonth.get(monthKey(toDate(j.createdAt)));
    if (!c) continue;
    c.count++;
    milestones.forEach((m, i) => {
      if (milestoneState(m, j.progress).status === "done") c.done[i]++;
    });
  }
  return keys.map((k) => byMonth.get(k)!);
}

/** Jalons qu'un appelant peut cocher sur un dossier (REFERENT : référent MSDP de la personne). */
export function editableMilestoneIds(
  milestones: readonly Pick<JourneyMilestoneDef, "id" | "editors">[],
  roles: { manage: boolean; teams: readonly JourneyEditor[] },
  isReferent: boolean
): string[] {
  const teams: JourneyEditor[] = isReferent ? [...roles.teams, "REFERENT"] : [...roles.teams];
  return milestones.filter((m) => canEditMilestone(m, { manage: roles.manage, teams })).map((m) => m.id);
}
