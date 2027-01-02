import { z } from "zod";
import type {
  TicketingAgeGroup,
  TicketingChargeStatus,
  TicketingEventStatus,
  TicketingOptionScope,
  TicketingOptionType,
  TicketingPaymentMethod,
  TicketingRole,
} from "@/generated/prisma/enums";
import { ibanError, normalizeIban } from "@/lib/iban";
import { assetIdsOf, siteDocumentSchema } from "@/lib/site-engine/site-schemas";
import { optionalPhoneSchema, requiredPhoneSchema } from "@/lib/phone";

export { blockingChecks, readinessChecks, type ReadinessCheck, type ReadinessEvent } from "./readiness";
export * from "@/lib/site-engine/site-schemas";
export * from "./site-describe";
export { RichTextError, parseInline, parseRichText, richTextToMarkdown } from "@/lib/site-engine/rich-text";
export { MIN_CONTRAST, MIN_CONTRAST_LARGE, contrastIssues, contrastRatio, hexToRgb, luminance, readableOn, surfaceColors, worstContrast, type ContrastIssue } from "@/lib/site-engine/contrast";

/**
 * Schémas purs de la billetterie (spec 074), partagés par les contrats d'API (ADR-0023), les
 * services et les écrans. Les montants se saisissent en euros.
 */

export const AGE_GROUPS = ["ADULT", "TEEN", "CHILD", "INFANT"] as const satisfies readonly TicketingAgeGroup[];
export const AGE_GROUP_LABEL: Record<TicketingAgeGroup, string> = {
  ADULT: "Adulte",
  TEEN: "12–17 ans",
  CHILD: "Enfant",
  INFANT: "Moins de 3 ans",
};
/** Mineurs : tout sauf adulte. */
export const isMinor = (g: TicketingAgeGroup) => g !== "ADULT";

export const EVENT_STATUSES = ["DRAFT", "OPEN", "CLOSED", "ARCHIVED"] as const satisfies readonly TicketingEventStatus[];
export const EVENT_STATUS_LABEL: Record<TicketingEventStatus, string> = {
  DRAFT: "Brouillon",
  OPEN: "Inscriptions ouvertes",
  CLOSED: "Inscriptions closes",
  ARCHIVED: "Clôturé",
};

export const ROLES = ["ORGANIZER", "TREASURER", "RECEPTION", "CATERING", "OBSERVER", "COMMUNICATION"] as const satisfies readonly TicketingRole[];
export const ROLE_LABEL: Record<TicketingRole, string> = {
  ORGANIZER: "Organisateur",
  TREASURER: "Trésorier",
  RECEPTION: "Accueil / sécurité",
  CATERING: "Restauration",
  OBSERVER: "Observateur",
  COMMUNICATION: "Communication (site)",
};

export const OPTION_TYPES = ["CHOICE", "QUANTITY", "CHECKBOX"] as const satisfies readonly TicketingOptionType[];
export const OPTION_TYPE_LABEL: Record<TicketingOptionType, string> = {
  CHOICE: "Choix unique (menu)",
  QUANTITY: "Quantité",
  CHECKBOX: "Case à cocher",
};
export const OPTION_SCOPES = ["PARTICIPANT", "BOOKING"] as const satisfies readonly TicketingOptionScope[];
export const OPTION_SCOPE_LABEL: Record<TicketingOptionScope, string> = {
  PARTICIPANT: "Par participant",
  BOOKING: "Par réservation",
};

export const PAYMENT_METHODS = ["WERO", "REVOLUT", "PAYPAL", "TRANSFER", "CASH", "CHEQUE"] as const satisfies readonly TicketingPaymentMethod[];
export const PAYMENT_METHOD_LABEL: Record<TicketingPaymentMethod, string> = {
  WERO: "Wero",
  REVOLUT: "Revolut",
  PAYPAL: "PayPal",
  TRANSFER: "Virement",
  CASH: "Espèces",
  CHEQUE: "Chèque",
};
/** Moyens réglés à distance (déclarés par « J'ai payé »). */
export const REMOTE_METHODS = ["WERO", "REVOLUT", "PAYPAL", "TRANSFER"] as const;
/** Moyens encaissés en direct (accueil, restauration, trésorier). */
export const DIRECT_METHODS = ["CASH", "CHEQUE"] as const;

export const CHARGE_STATUS_LABEL: Record<TicketingChargeStatus, string> = {
  FREE: "Gratuit",
  DUE: "À régler",
  DECLARED: "Déclaré",
  PAID: "Payé",
  REFUND_DUE: "À rembourser",
  REFUNDED: "Remboursé",
  RELEASED: "Libéré",
  CANCELLED: "Annulé",
};

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);
const money = z.coerce.number().min(0).max(10_000).transform((v) => Math.round(v * 100) / 100);
const isoDate = z.coerce.date();
const httpsUrl = z
  .string()
  .trim()
  .max(300)
  .pipe(z.url())
  .refine((v) => v.startsWith("https://"), "Lien en https uniquement");
const email = z.string().trim().toLowerCase().max(191).pipe(z.email());

// ── Moyens de paiement ───────────────────────────────────────────────────────

export const paymentMethodsSchema = z
  .object({
    wero: z.object({ target: text(120) }).nullish(),
    revolut: z.object({ link: httpsUrl }).nullish(),
    paypal: z.object({ link: httpsUrl }).nullish(),
    transfer: z
      .object({
        iban: z
          .string()
          .trim()
          .max(42)
          .transform(normalizeIban)
          .superRefine((v, ctx) => {
            const message = ibanError(v);
            if (message) ctx.addIssue({ code: "custom", message });
          }),
        holder: text(120),
      })
      .nullish(),
    cash: z.boolean().default(false),
    cheque: z.boolean().default(false),
  })
  .strict();
export type PaymentMethodsConfig = z.infer<typeof paymentMethodsSchema>;

/** Lecture tolérante de la colonne JSON (jamais d'erreur à l'affichage). */
export function readPaymentMethods(value: unknown): PaymentMethodsConfig {
  const parsed = paymentMethodsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : { cash: false, cheque: false };
}

/** Moyens réellement proposés au participant. */
export function enabledMethods(config: PaymentMethodsConfig): TicketingPaymentMethod[] {
  const out: TicketingPaymentMethod[] = [];
  if (config.wero) out.push("WERO");
  if (config.revolut) out.push("REVOLUT");
  if (config.paypal) out.push("PAYPAL");
  if (config.transfer) out.push("TRANSFER");
  if (config.cash) out.push("CASH");
  if (config.cheque) out.push("CHEQUE");
  return out;
}

// ── Questions supplémentaires ────────────────────────────────────────────────

export const questionSchema = z.object({
  id: z.string().trim().min(1).max(40),
  label: text(200),
  required: z.boolean().default(false),
});
export const questionsSchema = z.array(questionSchema).max(10);
export type TicketingQuestion = z.infer<typeof questionSchema>;

export function readQuestions(value: unknown): TicketingQuestion[] {
  const parsed = questionsSchema.safeParse(value ?? []);
  return parsed.success ? parsed.data : [];
}

// ── Événement ────────────────────────────────────────────────────────────────

export const eventCreateSchema = z
  .object({
    title: text(150),
    startsAt: isoDate,
    endsAt: isoDate,
    capacity: z.coerce.number().int().min(1).max(100_000),
    description: optionalText(5000),
    location: optionalText(200),
    address: optionalText(300),
  })
  .refine((d) => d.endsAt > d.startsAt, { message: "La fin doit suivre le début", path: ["endsAt"] });

export const tariffSchema = z.object({ ageGroup: z.enum(AGE_GROUPS), price: money });

export const eventUpdateSchema = z
  .object({
    title: text(150),
    description: optionalText(5000),
    location: optionalText(200),
    address: optionalText(300),
    startsAt: isoDate,
    endsAt: isoDate,
    registrationDeadline: isoDate.nullable(),
    capacity: z.coerce.number().int().min(1).max(100_000),
    seatsOpen: z.coerce.number().int().min(0).max(100_000),
    status: z.enum(EVENT_STATUSES),
    tariffs: z.array(tariffSchema).max(4),
    paymentMethods: paymentMethodsSchema,
    optionPaymentDeadline: isoDate.nullable(),
    reminderDaysBefore: z.coerce.number().int().min(0).max(30),
    allowOnsitePayment: z.boolean(),
    allowUnaccompaniedMinors: z.boolean(),
    allowWalkIns: z.boolean(),
    ticketsEnabled: z.boolean(),
    entryRefundable: z.boolean(),
    entryRefundDeadline: isoDate.nullable(),
    questions: questionsSchema,
    referencePrefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{2,8}$/, "2 à 8 lettres ou chiffres"),
    retentionDays: z.coerce.number().int().min(7).max(730),
  })
  .partial()
  .strict()
  .superRefine((d, ctx) => {
    if (d.startsAt && d.endsAt && d.endsAt <= d.startsAt) {
      ctx.addIssue({ code: "custom", message: "La fin doit suivre le début", path: ["endsAt"] });
    }
    if (d.capacity !== undefined && d.seatsOpen !== undefined && d.seatsOpen > d.capacity) {
      ctx.addIssue({ code: "custom", message: "Les places ouvertes ne dépassent pas la jauge", path: ["seatsOpen"] });
    }
    if (d.tariffs && new Set(d.tariffs.map((t) => t.ageGroup)).size !== d.tariffs.length) {
      ctx.addIssue({ code: "custom", message: "Un tarif par tranche d'âge", path: ["tariffs"] });
    }
  });
export type EventUpdateInput = z.infer<typeof eventUpdateSchema>;

// ── Options et variantes ─────────────────────────────────────────────────────

/** Champs d'une variante que la restauration compose (lot 3) — l'organisateur aussi. */
export const variantSchema = z
  .object({
    label: text(120),
    description: optionalText(300),
    allergens: optionalText(200),
    stock: z.coerce.number().int().min(0).max(100_000).nullable(),
    prepared: z.coerce.number().int().min(0).max(100_000).nullable(),
    closed: z.boolean(),
    position: z.coerce.number().int().min(0).max(1000),
  })
  .partial()
  .strict();
export const variantCreateSchema = z
  .object({
    label: text(120),
    description: optionalText(300),
    allergens: optionalText(200),
    stock: z.coerce.number().int().min(0).max(100_000).nullish(),
    /** Rang dans l'option ; à la fin par défaut. */
    position: z.coerce.number().int().min(0).max(1000).optional(),
  })
  .strict();

const dependsOnSchema = z.array(z.string().min(1).max(40)).max(30).transform((ids) => [...new Set(ids)]);
/** Spec 104 : tranches d'âge à qui l'option est proposée ; vide : toutes. */
const ageGroupsSchema = z.array(z.enum(AGE_GROUPS)).max(AGE_GROUPS.length).transform((groups) => AGE_GROUPS.filter((g) => groups.includes(g)));

/** Champs d'une option réservés à l'organisateur (ce qui engage les inscrits). */
export const optionSchema = z
  .object({
    label: text(120),
    description: optionalText(500),
    type: z.enum(OPTION_TYPES),
    scope: z.enum(OPTION_SCOPES),
    price: money,
    stock: z.coerce.number().int().min(0).max(100_000).nullable(),
    pickup: z.boolean(),
    namedPrep: z.boolean(),
    refundable: z.boolean(),
    refundDeadline: isoDate.nullable(),
    active: z.boolean(),
    position: z.coerce.number().int().min(0).max(1000),
    /** Groupe au choix unique (« Repas ») : une seule de ses options par participant ou réservation. */
    choiceGroup: optionalText(60),
    /** Choix obligatoire quand l'option est proposée (spec 101) ; groupe entier pour une option groupée. */
    required: z.boolean(),
    /** Proposée seulement si l'une de ces options est choisie (identifiants) ; vide : toujours. */
    dependsOn: dependsOnSchema,
    /** Réservée à ces tranches d'âge (option par participant) ; vide : toutes. */
    ageGroups: ageGroupsSchema,
  })
  .strict();
export const optionCreateSchema = optionSchema
  .partial({
    description: true,
    stock: true,
    pickup: true,
    namedPrep: true,
    refundable: true,
    refundDeadline: true,
    active: true,
    position: true,
    choiceGroup: true,
    required: true,
    dependsOn: true,
    ageGroups: true,
  })
  .extend({ variants: z.array(z.object({ label: text(120) })).max(20).optional() });
export const optionUpdateSchema = optionSchema.partial();

// ── Rôles ────────────────────────────────────────────────────────────────────

export const rolesSchema = z
  .object({
    roles: z.array(z.object({ userId: z.string().min(1).max(40), role: z.enum(ROLES) })).max(200),
  })
  .strict();

// ── Inscription (public) ─────────────────────────────────────────────────────

export const selectionSchema = z
  .object({
    optionId: z.string().min(1).max(40),
    variantId: z.string().min(1).max(40).nullish(),
    quantity: z.coerce.number().int().min(1).max(20).default(1),
  })
  .strict();
export type OptionSelection = z.infer<typeof selectionSchema>;

export const participantInputSchema = z
  .object({
    firstName: text(80),
    lastName: text(80),
    ageGroup: z.enum(AGE_GROUPS),
    options: z.array(selectionSchema).max(20).default([]),
  })
  .strict();
export type ParticipantInput = z.infer<typeof participantInputSchema>;

export const contactSchema = z
  .object({
    name: text(150),
    email,
    phone: optionalPhoneSchema(40).transform((v) => v ?? null),
  })
  .strict();

export const guardianSchema = z
  .object({
    name: text(150),
    phone: requiredPhoneSchema(40),
    consent: z.literal(true),
  })
  .strict();

/** Participants actifs d'une réservation, à la création comme par ajout. */
export const MAX_BOOKING_PARTICIPANTS = 20;

export const bookingCreateSchema = z
  .object({
    participants: z.array(participantInputSchema).min(1).max(MAX_BOOKING_PARTICIPANTS),
    bookingOptions: z.array(selectionSchema).max(20).default([]),
    answers: z.record(z.string().max(40), z.string().trim().max(500)).default({}),
    contact: contactSchema,
    guardian: guardianSchema.nullish(),
    turnstileToken: z.string().max(4096).optional(),
  })
  .strict();
export type BookingCreateInput = z.infer<typeof bookingCreateSchema>;

export const recoverSchema = z
  .object({
    email,
    turnstileToken: z.string().max(4096).optional(),
  })
  .strict();

/** Modifications par le titulaire (lien « Ma réservation »). */
export const bookingPatchSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("updateOptions"),
      participants: z
        .array(z.object({ participantId: z.string().min(1).max(40), options: z.array(selectionSchema).max(20) }).strict())
        .max(20),
      bookingOptions: z.array(selectionSchema).max(20),
    })
    .strict(),
  z.object({ action: z.literal("addParticipant"), participant: participantInputSchema }).strict(),
  z
    .object({
      action: z.literal("renameParticipant"),
      participantId: z.string().min(1).max(40),
      firstName: text(80),
      lastName: text(80),
    })
    .strict(),
  z.object({ action: z.literal("updatePhone"), phone: contactSchema.shape.phone }).strict(),
  z.object({ action: z.literal("cancelParticipant"), participantId: z.string().min(1).max(40) }).strict(),
  z.object({ action: z.literal("cancelBooking") }).strict(),
]);
export type BookingPatchInput = z.infer<typeof bookingPatchSchema>;

export const declarePaymentSchema = z.object({ method: z.enum(REMOTE_METHODS) }).strict();

// ── Règlements (équipe) ──────────────────────────────────────────────────────

export const chargeRefSchema = z
  .object({ type: z.enum(["entry", "item"]), id: z.string().min(1).max(40) })
  .strict();
export type ChargeRef = z.infer<typeof chargeRefSchema>;

export const receiptSchema = z
  .object({
    method: z.enum(PAYMENT_METHODS),
    charges: z.array(chargeRefSchema).min(1).max(100),
    opId: z.string().min(8).max(64).optional(),
  })
  .strict();

export const paymentActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("confirm") }).strict(),
  z.object({ action: z.literal("reject"), reason: text(300) }).strict(),
]);

export const refundSchema = z
  .object({
    method: z.enum(PAYMENT_METHODS),
    charges: z.array(chargeRefSchema).min(1).max(100),
  })
  .strict();

export const organizerBookingPatchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancelParticipant"), participantId: z.string().min(1).max(40) }).strict(),
  z.object({ action: z.literal("cancelBooking") }).strict(),
  z.object({ action: z.literal("remind") }).strict(),
]);

export const EXPORT_TYPES = ["participants", "payments", "refunds", "options", "passages"] as const;
export type ExportType = (typeof EXPORT_TYPES)[number];

// ── Formes renvoyées au public ───────────────────────────────────────────────

export interface PublicVariant {
  id: string;
  label: string;
  description: string | null;
  allergens: string | null;
  remaining: number | null;
}
export interface PublicOption {
  id: string;
  label: string;
  description: string | null;
  type: TicketingOptionType;
  scope: TicketingOptionScope;
  price: number;
  remaining: number | null;
  refundable: boolean;
  refundDeadline: string | null;
  /** Groupe au choix unique, ou `null`. */
  choiceGroup: string | null;
  /** Choix obligatoire quand l'option est proposée (spec 101). */
  required: boolean;
  /** Proposée seulement si l'une de ces options est choisie ; vide : toujours. */
  dependsOn: string[];
  /** Spec 104 : proposée seulement à ces tranches d'âge ; vide : toutes. */
  ageGroups: TicketingAgeGroup[];
  variants: PublicVariant[];
}
export interface PublicEvent {
  id: string;
  churchSlug: string;
  churchName: string;
  slug: string;
  title: string;
  description: string | null;
  location: string | null;
  hasPoster: boolean;
  startsAt: string;
  endsAt: string;
  registrationDeadline: string | null;
  status: TicketingEventStatus;
  /** Inscription possible maintenant ; sinon `closedReason`. */
  open: boolean;
  closedReason: string | null;
  seatsRemaining: number;
  tariffs: { ageGroup: TicketingAgeGroup; price: number }[];
  options: PublicOption[];
  questions: TicketingQuestion[];
  methods: TicketingPaymentMethod[];
  allowUnaccompaniedMinors: boolean;
  /** Faux : événement sans billets (spec 106). */
  ticketsEnabled: boolean;
  optionPaymentDeadline: string | null;
}

/** Instructions de paiement montrées au participant (jamais les coordonnées de l'église). */
export interface PaymentInstructions {
  reference: string;
  wero: string | null;
  revolut: string | null;
  paypal: string | null;
  transfer: { iban: string; holder: string } | null;
  cash: boolean;
  cheque: boolean;
}

export function paymentInstructions(reference: string, config: PaymentMethodsConfig): PaymentInstructions {
  return {
    reference,
    wero: config.wero?.target ?? null,
    revolut: config.revolut?.link ?? null,
    paypal: config.paypal?.link ?? null,
    transfer: config.transfer ? { iban: config.transfer.iban, holder: config.transfer.holder } : null,
    cash: config.cash,
    cheque: config.cheque,
  };
}

export function formatEuros(value: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(value);
}

// ── Choix obligatoires et conditionnels (spec 101, client et serveur) ────────

/** Ce que les règles d'obligation lisent d'une option. */
export interface DependencyOption {
  id: string;
  label: string;
  scope: TicketingOptionScope;
  active?: boolean;
  choiceGroup?: string | null;
  required?: boolean;
  dependsOn?: readonly string[] | null;
}

/** Lit la colonne JSON `ageGroups` (spec 104) : tranches connues, dans l'ordre, `[]` sinon. */
export function readAgeGroups(value: unknown): TicketingAgeGroup[] {
  return Array.isArray(value) ? AGE_GROUPS.filter((g) => value.includes(g)) : [];
}

/** Option proposée à cette tranche d'âge : sans restriction, ou tranche listée (spec 104). */
export function openToAge(option: { ageGroups?: readonly TicketingAgeGroup[] | null }, ageGroup: TicketingAgeGroup): boolean {
  return !option.ageGroups?.length || option.ageGroups.includes(ageGroup);
}

/** Libellé court des tranches d'une option, « Toutes » sans restriction. */
export function ageGroupsText(groups: readonly TicketingAgeGroup[] | null | undefined): string {
  return groups?.length ? groups.map((g) => AGE_GROUP_LABEL[g]).join(", ") : "Toutes";
}

/** Lit la colonne JSON `dependsOn` : liste d'identifiants, `[]` sinon. */
export function readDependsOn(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/**
 * Options proposées à un porteur selon ce qu'il a choisi : active, et sans condition ou l'une de
 * ses conditions choisie et elle-même proposée (chaînes). Une boucle n'est jamais proposée.
 */
export function applicableOptionIds(options: readonly DependencyOption[], selected: Iterable<string>): Set<string> {
  const byId = new Map(options.map((o) => [o.id, o]));
  const chosen = new Set(selected);
  const memo = new Map<string, boolean>();
  const visit = (id: string, path: Set<string>): boolean => {
    const known = memo.get(id);
    if (known !== undefined) return known;
    const option = byId.get(id);
    if (!option || option.active === false || path.has(id)) return false;
    const deps = option.dependsOn ?? [];
    const next = new Set(path).add(id);
    const ok = deps.length === 0 || deps.some((d) => chosen.has(d) && visit(d, next));
    memo.set(id, ok);
    return ok;
  };
  return new Set(options.filter((o) => visit(o.id, new Set())).map((o) => o.id));
}

/** Retire, jusqu'à stabilité, les choix d'options qui ne sont plus proposées. */
export function pruneSelected(options: readonly DependencyOption[], selected: Iterable<string>): Set<string> {
  let current = new Set(selected);
  for (;;) {
    const applicable = applicableOptionIds(options, current);
    const next = new Set([...current].filter((id) => applicable.has(id)));
    if (next.size === current.size) return next;
    current = next;
  }
}

/** Question obligatoire restée sans réponse : une option seule ou un groupe au choix unique. */
export interface MissingChoice {
  label: string;
  optionIds: string[];
}

/** Obligations proposées et non satisfaites (un groupe : une option choisie suffit). */
export function missingRequired(options: readonly DependencyOption[], selected: Iterable<string>): MissingChoice[] {
  const chosen = new Set(selected);
  const applicable = applicableOptionIds(options, chosen);
  const units = new Map<string, DependencyOption[]>();
  for (const o of options) {
    if (!applicable.has(o.id)) continue;
    const key = o.choiceGroup ? `g:${o.choiceGroup}` : `o:${o.id}`;
    units.set(key, [...(units.get(key) ?? []), o]);
  }
  const missing: MissingChoice[] = [];
  for (const [key, members] of units) {
    if (!members.some((m) => m.required) || members.some((m) => chosen.has(m.id))) continue;
    missing.push({ label: key.startsWith("g:") ? key.slice(2) : members[0].label, optionIds: members.map((m) => m.id) });
  }
  return missing;
}

/** Message d'une obligation manquante, nommant le porteur. */
export const missingChoiceMessage = (who: string, m: MissingChoice) => `${who} : choix requis pour « ${m.label} ».`;

/**
 * Premier défaut d'un paramétrage d'options, `null` s'il est cohérent : condition inconnue, sur
 * elle-même, d'un autre porteur, dans le même groupe au choix unique (jamais réunies), boucle.
 */
export function dependencyError(options: readonly DependencyOption[]): string | null {
  const byId = new Map(options.map((o) => [o.id, o]));
  for (const o of options) {
    for (const d of o.dependsOn ?? []) {
      const dep = byId.get(d);
      if (!dep) return `« ${o.label} » dépend d'une option inconnue.`;
      if (dep.id === o.id) return `« ${o.label} » ne peut pas dépendre d'elle-même.`;
      if (dep.scope !== o.scope) return `« ${o.label} » et « ${dep.label} » doivent être toutes deux par participant ou toutes deux par réservation.`;
      if (o.choiceGroup && dep.choiceGroup === o.choiceGroup) {
        return `« ${o.label} » ne peut pas dépendre de « ${dep.label} » : elles sont dans le même groupe au choix unique et ne sont jamais choisies ensemble.`;
      }
    }
  }
  const state = new Map<string, "visiting" | "done">();
  const cycle = (id: string): boolean => {
    if (state.get(id) === "done") return false;
    if (state.get(id) === "visiting") return true;
    state.set(id, "visiting");
    const found = (byId.get(id)?.dependsOn ?? []).some(cycle);
    state.set(id, "done");
    return found;
  };
  const looping = options.find((o) => cycle(o.id));
  return looping ? `Les conditions de « ${looping.label} » forment une boucle.` : null;
}

// ── Codes scannés (client et serveur) ────────────────────────────────────────

/** Préfixes des QR non-URL : ils disent au scanner ce qu'il lit. */
export const QR_PREFIX = {
  scan: "KOINONIA-RESA:",
  badge: "KOINONIA-BADGE:",
  label: "KOINONIA-REPAS:",
} as const;

export type ScannedScope = "ticket" | keyof typeof QR_PREFIX;

const TOKEN_RE = /^[0-9a-f]{64}$/;

/**
 * Lit un code scanné : URL de billet (`…/billet/<jeton>`), code de réservation, badge ou
 * étiquette. Renvoie la portée et le jeton, ou `null` si le code n'est pas de Koinonia.
 */
export function parseScannedCode(raw: string): { scope: ScannedScope; token: string } | null {
  const value = raw.trim();
  const ticket = /\/billet\/([0-9a-f]{64})(?:[/?#]|$)/.exec(value);
  if (ticket) return { scope: "ticket", token: ticket[1] };
  for (const [scope, prefix] of Object.entries(QR_PREFIX) as [keyof typeof QR_PREFIX, string][]) {
    if (value.startsWith(prefix)) {
      const token = value.slice(prefix.length);
      return TOKEN_RE.test(token) ? { scope, token } : null;
    }
  }
  return null;
}

// ── Équipe et contrôle (lot 2) ───────────────────────────────────────────────

export const postSchema = z.object({ name: text(120) }).strict();

/** Modification d'une affectation : poste et créneau (la personne ne change pas). */
export const assignmentUpdateSchema = z
  .object({
    postId: z.string().min(1).max(40).nullable(),
    startsAt: isoDate.nullable(),
    endsAt: isoDate.nullable(),
  })
  .partial()
  .strict();

export const assignmentSchema = z
  .object({
    postId: z.string().min(1).max(40).nullish(),
    userId: z.string().min(1).max(40).nullish(),
    guestName: optionalText(150),
    startsAt: isoDate.nullish(),
    endsAt: isoDate.nullish(),
  })
  .strict()
  .refine((d) => !!d.userId !== !!d.guestName, { message: "Un compte ou le nom d'un intervenant", path: ["userId"] });

const opId = z.string().min(8).max(64).regex(/^[\w-]+$/);
const scannedAt = z.coerce.date();

export const syncOpSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("passage"),
      id: opId,
      subject: z.enum(["PARTICIPANT", "STAFF"]),
      participantId: z.string().min(1).max(64).optional(),
      assignmentId: z.string().min(1).max(64).optional(),
      direction: z.enum(["IN", "OUT"]),
      scannedAt,
      gate: z.string().trim().max(60).optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("manual"),
      id: opId,
      direction: z.enum(["IN", "OUT"]),
      reason: text(200),
      scannedAt,
      gate: z.string().trim().max(60).optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("walkin"),
      id: opId,
      participants: z
        .array(z.object({ firstName: text(80), lastName: text(80), ageGroup: z.enum(AGE_GROUPS) }).strict())
        .min(1)
        .max(10),
      phone: optionalPhoneSchema(40),
      method: z.enum(DIRECT_METHODS).nullish(),
      enter: z.boolean().default(true),
      scannedAt,
      gate: z.string().trim().max(60).optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("receipt"),
      id: opId,
      bookingId: z.string().min(1).max(64),
      participantIds: z.array(z.string().min(1).max(64)).min(1).max(20),
      method: z.enum(DIRECT_METHODS),
    })
    .strict(),
  z
    .object({
      type: z.literal("delivery"),
      id: opId,
      itemId: z.string().min(1).max(64),
      /** Quantité **totale** remise après ce geste : rejouer l'opération ne compte rien de plus. */
      delivered: z.coerce.number().int().min(1).max(20),
      method: z.enum(DIRECT_METHODS).nullish(),
      scannedAt,
    })
    .strict(),
  z
    .object({
      type: z.literal("onsiteSale"),
      id: opId,
      optionId: z.string().min(1).max(64),
      variantId: z.string().min(1).max(64).nullish(),
      quantity: z.coerce.number().int().min(1).max(50),
      method: z.enum(DIRECT_METHODS),
      scannedAt,
    })
    .strict(),
]);
export type SyncOp = z.infer<typeof syncOpSchema>;

export const syncSchema = z
  .object({
    deviceId: z.string().min(8).max(64).regex(/^[\w-]+$/),
    clientTime: z.coerce.date(),
    ops: z.array(syncOpSchema).max(500),
  })
  .strict();

export const snapshotQuerySchema = z.object({ for: z.enum(["reception", "catering"]) });

// ── Restauration (lot 3) ─────────────────────────────────────────────────────

export const LABEL_SETS = ["all", "variant", "booking", "changed"] as const;
export const labelsQuerySchema = z.object({
  set: z.enum(LABEL_SETS).default("all"),
  variantId: z.string().min(1).max(40).optional(),
  bookingId: z.string().min(1).max(64).optional(),
});
export const markPrintedSchema = z.object({ itemIds: z.array(z.string().min(1).max(64)).min(1).max(1000) }).strict();

// ── Export et import d'un événement (JSON versionné, entre instances) ────────

export const EXPORT_FORMAT = "koinonia-ticketing-event";
export const EXPORT_VERSION = 1;
/** Poids total des images (base64) d'un import : borné pour tenir dans la confirmation de l'assistant. */
export const MAX_IMPORT_IMAGES_CHARS = 14_000_000;

const exportId = z.string().regex(/^o\d{1,3}$/, "Identifiant d'option de la forme o1, o2…");
const rank = z.coerce.number().int().min(0).max(1000);
const stockOrNull = z.coerce.number().int().min(0).max(100_000).nullable();

/**
 * Format d'échange : aucune donnée personnelle, aucun IBAN, aucun identifiant de compte ni
 * d'inscrit ; les moyens de paiement se réduisent à espèces et chèque (le reste est à ressaisir).
 * Mêmes bornes que les écrans ; tout champ inconnu est refusé.
 */
export const eventExportSchema = z
  .object({
    format: z.literal(EXPORT_FORMAT),
    version: z.literal(EXPORT_VERSION),
    event: z
      .object({
        title: text(150),
        description: optionalText(5000),
        location: optionalText(200),
    address: optionalText(300),
        startsAt: isoDate,
        endsAt: isoDate,
        registrationDeadline: isoDate.nullable(),
        capacity: z.coerce.number().int().min(1).max(100_000),
        seatsOpen: z.coerce.number().int().min(0).max(100_000),
        optionPaymentDeadline: isoDate.nullable(),
        reminderDaysBefore: z.coerce.number().int().min(0).max(30),
        allowOnsitePayment: z.boolean(),
        allowUnaccompaniedMinors: z.boolean(),
        allowWalkIns: z.boolean(),
        /** Absent des exports antérieurs à la spec 106 : billets actifs. */
        ticketsEnabled: z.boolean().optional(),
        entryRefundable: z.boolean(),
        entryRefundDeadline: isoDate.nullable(),
        questions: questionsSchema,
        retentionDays: z.coerce.number().int().min(7).max(730),
        paymentMethods: z.object({ cash: z.boolean(), cheque: z.boolean() }).strict(),
      })
      .strict(),
    tariffs: z.array(tariffSchema.strict()).max(4),
    options: z
      .array(
        z
          .object({
            id: exportId,
            label: text(120),
            description: optionalText(500),
            type: z.enum(OPTION_TYPES),
            scope: z.enum(OPTION_SCOPES),
            price: money,
            stock: stockOrNull,
            pickup: z.boolean(),
            namedPrep: z.boolean(),
            refundable: z.boolean(),
            refundDeadline: isoDate.nullable(),
            active: z.boolean(),
            position: rank,
            choiceGroup: optionalText(60),
            // Spec 101 : facultatifs, un export antérieur reste valide.
            required: z.boolean().default(false),
            dependsOn: z.array(exportId).max(30).default([]),
            // Spec 104 : facultatif, un export antérieur reste valide.
            ageGroups: z.array(z.enum(AGE_GROUPS)).max(AGE_GROUPS.length).default([]),
          })
          .strict()
      )
      .max(30),
    variants: z
      .array(z.object({ optionId: exportId, label: text(120), description: optionalText(300), allergens: optionalText(200), stock: stockOrNull, position: rank }).strict())
      .max(300),
    posts: z.array(z.object({ name: text(120), position: rank }).strict()).max(50),
    site: z.object({ document: siteDocumentSchema, afterCloseDays: z.coerce.number().int().min(1).max(365) }).strict().nullable(),
    assets: z
      .array(
        z
          .object({
            id: z.string().regex(/^[a-z0-9]{20,40}$/, "Identifiant d'image invalide"),
            name: z.string().trim().max(120),
            alt: text(200),
            mime: z.literal("image/webp"),
            base64: z.string().min(1).max(11_500_000),
          })
          .strict()
      )
      .max(60),
  })
  .strict()
  .superRefine((d, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    if (d.event.endsAt <= d.event.startsAt) issue(["event", "endsAt"], "La fin doit suivre le début");
    if (d.event.seatsOpen > d.event.capacity) issue(["event", "seatsOpen"], "Les places ouvertes ne dépassent pas la jauge");
    if (new Set(d.tariffs.map((t) => t.ageGroup)).size !== d.tariffs.length) issue(["tariffs"], "Un tarif par tranche d'âge");
    const optionIds = new Set(d.options.map((o) => o.id));
    if (optionIds.size !== d.options.length) issue(["options"], "Identifiants d'option en double");
    d.variants.forEach((v, i) => !optionIds.has(v.optionId) && issue(["variants", i, "optionId"], `Option inconnue : « ${v.optionId} »`));
    // Conditions des options (spec 101) : mêmes contrôles qu'à l'écran, dès l'aperçu.
    const ruleError = dependencyError(d.options);
    if (ruleError) issue(["options"], ruleError);
    const assetIds = new Set(d.assets.map((a) => a.id));
    if (assetIds.size !== d.assets.length) issue(["assets"], "Identifiants d'image en double");
    if (d.assets.reduce((n, a) => n + a.base64.length, 0) > MAX_IMPORT_IMAGES_CHARS) issue(["assets"], "Images trop lourdes ensemble (10 Mo environ au plus)");
    if (d.site) for (const id of assetIdsOf(d.site.document)) if (!assetIds.has(id)) issue(["site", "document"], `Image « ${id} » absente de la liste assets`);
  });
export type EventExport = z.infer<typeof eventExportSchema>;

export * from "./ticket-visual-schemas";
