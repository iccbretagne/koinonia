/**
 * Moteur de formulaires partagé (spec 079, ADR-0030, spec 103) : affichage conditionnel, pur,
 * utilisable côté serveur et navigateur. Partagé par les formulaires (`forms`) et le formulaire de
 * candidature (`serving`) sans dépendance entre modules.
 */

/** Types de question connus du moteur. */
export const ENGINE_QUESTION_TYPES = [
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
  "RATING",
  "CONSENT",
  "SESSION_LEVEL",
  "ADDRESS",
] as const;
export type EngineQuestionType = (typeof ENGINE_QUESTION_TYPES)[number];

/** Types à liste de choix. */
export const ENGINE_CHOICE_TYPES: readonly EngineQuestionType[] = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN"];

/** Réponse à « session et niveau » (lot 2). */
export interface RegistrationValue {
  sessionId: string;
  levelId: string;
  /** Indicatif, null pour un niveau d'entrée. */
  previousLevelDone: boolean | null;
}

/** Adresse postale (spec 103) : chaque partie est facultative. */
export interface AddressValue {
  street?: string;
  postalCode?: string;
  city?: string;
  country?: string;
}

export const ADDRESS_PARTS = ["street", "postalCode", "city", "country"] as const;

export type AnswerValue = string | number | boolean | string[] | RegistrationValue | AddressValue;

/** Une valeur vaut-elle la valeur attendue par une condition ? */
export function matchesCondition(value: unknown, expected: string): boolean {
  if (value === undefined || value === null) return false;
  if (Array.isArray(value)) return value.includes(expected);
  if (typeof value === "object") return false;
  return String(value) === expected;
}

interface Conditional {
  id: string;
  position: number;
  conditionQuestionId: string | null;
  conditionValue: string | null;
}

/**
 * Questions visibles pour ces valeurs : une question conditionnelle n'apparaît que si la question
 * dont elle dépend est elle-même visible et vaut la valeur attendue.
 */
export function visibleQuestionIds(questions: readonly Conditional[], values: Record<string, unknown>): Set<string> {
  const visible = new Set<string>();
  for (const q of [...questions].sort((a, b) => a.position - b.position)) {
    if (!q.conditionQuestionId || (visible.has(q.conditionQuestionId) && matchesCondition(values[q.conditionQuestionId], q.conditionValue ?? ""))) {
      visible.add(q.id);
    }
  }
  return visible;
}

/** « rue, CP ville, pays » (parties absentes omises), comme la fiche de candidature d'origine. */
export function formatAddress(a: AddressValue): string {
  return [a.street, [a.postalCode, a.city].filter(Boolean).join(" "), a.country].filter(Boolean).join(", ");
}
