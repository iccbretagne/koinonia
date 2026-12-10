import { z } from "zod";

/**
 * Définition du formulaire de candidature d'une église (spec 103) : schéma pur, partagé par le
 * serveur, les contrats d'API et l'écran de construction. Le vocabulaire des questions est celui
 * du moteur de formulaires (`src/lib/form-engine`), plus la photo d'identité.
 */

export const SERVING_QUESTION_TYPES = [
  "SHORT_TEXT",
  "LONG_TEXT",
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "DROPDOWN",
  "YES_NO",
  "NUMBER",
  "DATE",
  "EMAIL",
  "PHONE",
  "ADDRESS",
  "PHOTO",
] as const;
export type ServingQuestionType = (typeof SERVING_QUESTION_TYPES)[number];

export const SERVING_QUESTION_TYPE_LABELS: Record<ServingQuestionType, string> = {
  SHORT_TEXT: "Texte court",
  LONG_TEXT: "Texte long",
  SINGLE_CHOICE: "Choix unique",
  MULTIPLE_CHOICE: "Choix multiple",
  DROPDOWN: "Liste déroulante",
  YES_NO: "Oui / non",
  NUMBER: "Nombre",
  DATE: "Date",
  EMAIL: "Email",
  PHONE: "Téléphone",
  ADDRESS: "Adresse postale",
  PHOTO: "Photo d'identité",
};

/** Types proposés à l'ajout d'une question (la photo est réservée à son rôle). */
export const ADDABLE_QUESTION_TYPES = SERVING_QUESTION_TYPES.filter((t) => t !== "PHOTO");

export const SERVING_CHOICE_TYPES: readonly ServingQuestionType[] = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN"];

/** Rôles d'identité : questions indispensables au fonctionnement des candidatures. */
export const IDENTITY_ROLES = ["firstName", "lastName", "birthDate", "phone", "email", "photo"] as const;
export type IdentityRole = (typeof IDENTITY_ROLES)[number];

/** Type imposé par rôle, et caractère obligatoire verrouillé. */
export const IDENTITY_ROLE_RULES: Record<IdentityRole, { type: ServingQuestionType; required: boolean | null; label: string }> = {
  firstName: { type: "SHORT_TEXT", required: true, label: "Prénom" },
  lastName: { type: "SHORT_TEXT", required: true, label: "Nom" },
  birthDate: { type: "DATE", required: true, label: "Date de naissance" },
  // Téléphone et email : « au moins l'un des deux », l'église peut rendre l'un ou l'autre obligatoire.
  phone: { type: "PHONE", required: null, label: "Téléphone" },
  email: { type: "EMAIL", required: null, label: "Email" },
  photo: { type: "PHOTO", required: true, label: "Photo d'identité" },
};

/** Longueur maximale stockée par colonne d'identité (`serving_applications`). */
export const IDENTITY_MAX_LENGTH = { firstName: 100, lastName: 100, phone: 30, email: 200 } as const;

export const MAX_SECTIONS = 12;
export const MAX_QUESTIONS = 80;
export const MAX_CHOICES = 50;

const key = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9_-]+$/, "Clé invalide");

const shortText = (max: number) => z.string().trim().max(max);

export const servingChoiceSchema = z.object({ key, label: z.string().trim().min(1, "Choix sans libellé").max(200) });

export const servingQuestionConfigSchema = z
  .object({
    min: z.number().int().min(-1_000_000).max(1_000_000).optional(),
    max: z.number().int().min(-1_000_000).max(1_000_000).optional(),
    maxLength: z.number().int().min(1).max(5000).optional(),
    pastOnly: z.boolean().optional(),
    placeholder: shortText(100).optional(),
    autoComplete: z
      .string()
      .max(40)
      .regex(/^[a-z0-9 -]*$/)
      .optional(),
  })
  .strict();

export const servingSheetSchema = z
  .object({
    /** Libellé sur la fiche et le PDF, à défaut celui du formulaire. */
    label: shortText(150).optional(),
    /** Encart d'identité (à côté de la photo) ou rubrique de la section. */
    placement: z.enum(["identity", "section"]).optional(),
    /** Pleine largeur sur la fiche et le PDF. */
    wide: z.boolean().optional(),
    /** Sans réponse : masquée, ou « Non renseigné ». Défaut : selon le type. */
    emptyAs: z.enum(["hide", "notAnswered"]).optional(),
    /** « Afficher dans le PDF » (défaut : oui). */
    pdf: z.boolean().optional(),
  })
  .strict();

export const servingQuestionSchema = z
  .object({
    key,
    type: z.enum(SERVING_QUESTION_TYPES),
    label: z.string().trim().min(1, "Question sans libellé").max(300),
    /** Précision en clair après le libellé (« églises ICC, facultatif »). */
    note: shortText(150).optional(),
    help: shortText(500).optional(),
    required: z.boolean(),
    role: z.enum(IDENTITY_ROLES).optional(),
    config: servingQuestionConfigSchema.optional(),
    choices: z.array(servingChoiceSchema).max(MAX_CHOICES).optional(),
    condition: z.object({ questionKey: key, value: z.string().trim().min(1).max(100) }).nullable().optional(),
    /** Demi-largeur sur le formulaire : deux questions consécutives côte à côte. */
    half: z.boolean().optional(),
    sheet: servingSheetSchema.optional(),
  })
  .strict();
export type ServingQuestion = z.infer<typeof servingQuestionSchema>;

export const servingSectionSchema = z
  .object({
    key,
    title: z.string().trim().min(1, "Section sans titre").max(150),
    /** Titre sur la fiche et le PDF, à défaut celui du formulaire. */
    sheetTitle: shortText(150).optional(),
    intro: shortText(2000).optional(),
    questions: z.array(servingQuestionSchema).max(MAX_QUESTIONS),
  })
  .strict();
export type ServingSection = z.infer<typeof servingSectionSchema>;

export const servingFormDefinitionSchema = z
  .object({
    sections: z.array(servingSectionSchema).min(1).max(MAX_SECTIONS),
    /** Section « Qui verra ta fiche ? » : seule l'introduction est modifiable ({eglise}, {conservation}). */
    consent: z.object({ intro: z.string().trim().min(1).max(2000) }).strict(),
  })
  .strict();
export type ServingFormDefinition = z.infer<typeof servingFormDefinitionSchema>;

/** Variables de l'introduction du consentement. */
export const CONSENT_VARIABLES = ["{eglise}", "{conservation}"] as const;

/** Texte fixe de la case de consentement. */
export const CONSENT_LABEL = "J'accepte que ces informations soient utilisées pour étudier ma candidature au service.";

// ─── Règles structurelles (au-delà de la forme) ───────────────────────────────

/** Questions de la définition dans l'ordre d'affichage. */
export function allQuestions(def: ServingFormDefinition): ServingQuestion[] {
  return def.sections.flatMap((s) => s.questions);
}

/** Condition possible : une question précédente à choix ou oui/non. */
export function canBeConditionParent(q: Pick<ServingQuestion, "type">): boolean {
  return q.type === "YES_NO" || SERVING_CHOICE_TYPES.includes(q.type);
}

/**
 * Erreurs structurelles d'une définition, chacune nommant la question ou la section en cause.
 * Liste vide = définition acceptable.
 */
export function definitionErrors(def: ServingFormDefinition): string[] {
  const errors: string[] = [];
  const questions = allQuestions(def);
  if (questions.length > MAX_QUESTIONS) errors.push(`${MAX_QUESTIONS} questions au plus`);

  const sectionKeys = new Set<string>();
  for (const s of def.sections) {
    if (!s.title.trim()) errors.push("Une section n'a pas de titre");
    if (sectionKeys.has(s.key)) errors.push(`Section « ${s.title} » : clé en double`);
    sectionKeys.add(s.key);
  }

  const seen = new Map<string, ServingQuestion>();
  for (const q of questions) {
    const name = `« ${q.label} »`;
    if (!q.label.trim()) errors.push("Une question n'a pas de libellé");
    if (seen.has(q.key)) errors.push(`${name} : clé en double`);

    // Types et choix
    if (q.type === "PHOTO" && q.role !== "photo") errors.push(`${name} : la photo est réservée à la photo d'identité`);
    if (SERVING_CHOICE_TYPES.includes(q.type)) {
      if (!q.choices?.length) errors.push(`${name} : au moins un choix`);
      if (q.choices?.some((c) => !c.label.trim())) errors.push(`${name} : un choix n'a pas de libellé`);
      const choiceKeys = new Set(q.choices?.map((c) => c.key));
      if (choiceKeys.size !== (q.choices?.length ?? 0)) errors.push(`${name} : choix en double`);
    } else if (q.choices?.length) {
      errors.push(`${name} : seules les questions à choix ont des choix`);
    }
    const { min, max } = q.config ?? {};
    if (min !== undefined && max !== undefined && min > max) errors.push(`${name} : minimum supérieur au maximum`);

    // Rôles d'identité
    if (q.role) {
      const rule = IDENTITY_ROLE_RULES[q.role];
      if (q.type !== rule.type) errors.push(`${name} : le type de cette question ne peut pas changer`);
      if (rule.required === true && !q.required) errors.push(`${name} : cette question reste obligatoire`);
      if (q.condition) errors.push(`${name} : cette question ne peut pas être conditionnelle`);
    }

    // Condition : question précédente, à choix ou oui/non, valeur existante
    if (q.condition) {
      const parent = seen.get(q.condition.questionKey);
      if (!parent) errors.push(`${name} : la condition doit porter sur une question précédente`);
      else if (!canBeConditionParent(parent)) errors.push(`${name} : la condition doit porter sur un choix ou un oui/non`);
      else {
        const values = parent.type === "YES_NO" ? ["true", "false"] : (parent.choices ?? []).map((c) => c.key);
        if (!values.includes(q.condition.value)) errors.push(`${name} : valeur de condition inconnue`);
      }
    }
    seen.set(q.key, q);
  }

  for (const role of IDENTITY_ROLES) {
    const count = questions.filter((q) => q.role === role).length;
    if (count !== 1) errors.push(`Question « ${IDENTITY_ROLE_RULES[role].label} » ${count === 0 ? "manquante : elle ne peut pas être supprimée" : "en double"}`);
  }
  return errors;
}

/**
 * Réponses à garder quand le formulaire change sous les yeux du candidat : même clé, même type,
 * et pour une question à choix, seulement les choix qui existent encore.
 */
export function mergeAnswersOnChange(
  oldDef: ServingFormDefinition,
  newDef: ServingFormDefinition,
  answers: Record<string, unknown>
): Record<string, unknown> {
  const before = new Map(allQuestions(oldDef).map((q) => [q.key, q]));
  const kept: Record<string, unknown> = {};
  for (const q of allQuestions(newDef)) {
    const prev = before.get(q.key);
    if (!prev || prev.type !== q.type || !(q.key in answers)) continue;
    const value = answers[q.key];
    if (SERVING_CHOICE_TYPES.includes(q.type)) {
      const choices = new Set((q.choices ?? []).map((c) => c.key));
      if (Array.isArray(value)) kept[q.key] = value.filter((v) => typeof v === "string" && choices.has(v));
      else if (typeof value === "string" && choices.has(value)) kept[q.key] = value;
    } else {
      kept[q.key] = value;
    }
  }
  return kept;
}

// ─── Corps des routes ────────────────────────────────────────────────────────

export const servingFormQuerySchema = z.object({ churchId: z.string().min(1).max(40) });

export const servingFormDraftSchema = z.object({
  churchId: z.string().min(1).max(40),
  definition: servingFormDefinitionSchema,
  baseRevision: z.number().int().min(0),
});

export const servingFormActionSchema = z.object({
  churchId: z.string().min(1).max(40),
  action: z.enum(["publish", "discard"]),
  baseRevision: z.number().int().min(0),
});

/** Champs texte de l'envoi public (multipart), hors photo. */
export const publicApplicationSchema = z.object({
  /** Version vue par le candidat : « 0 » (formulaire par défaut) ou identifiant de version. */
  formVersion: z.string().min(1).max(40),
  /** Réponses par clé de question, en JSON (64 Ko au plus). */
  answers: z
    .string()
    .max(64 * 1024, "Réponses trop longues")
    .transform((v, ctx) => {
      try {
        const parsed: unknown = JSON.parse(v);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
      } catch {
        // signalé ci-dessous
      }
      ctx.addIssue({ code: "custom", message: "Réponses illisibles" });
      return z.NEVER;
    }),
  consent: z.enum(["on", "true"], { error: "Ton accord est nécessaire pour envoyer la fiche" }),
  turnstileToken: z.string().max(4096).optional(),
  /** Champ piège anti-robot : rempli = robot. */
  website: z.string().optional(),
});

/** Code de réponse quand le formulaire vu n'est plus accepté. */
export const FORM_CHANGED = "FORM_CHANGED";
