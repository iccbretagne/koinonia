import { ApiError } from "@/lib/api-utils";
import { parseAnswers, type AnswerValue, type EngineQuestion } from "@/lib/form-engine/engine";
import {
  allQuestions,
  IDENTITY_MAX_LENGTH,
  type IdentityRole,
  type ServingFormDefinition,
  type ServingQuestion,
} from "../form-schema";

/**
 * Règles pures du formulaire de candidature (spec 103) : passage de la définition au moteur de
 * formulaires, identité tirée des rôles, règle de contact.
 */

/** Questions de la définition pour le moteur (la photo, fichier à part, n'y figure pas). */
export function flattenQuestions(def: ServingFormDefinition): EngineQuestion[] {
  return allQuestions(def)
    .filter((q) => q.type !== "PHOTO")
    .map((q, position) => ({
      id: q.key,
      position,
      type: q.type as EngineQuestion["type"],
      label: q.label,
      required: q.required,
      config: q.config ?? null,
      conditionQuestionId: q.condition?.questionKey ?? null,
      conditionValue: q.condition?.value ?? null,
      choices: (q.choices ?? []).map((c) => ({ id: c.key, label: c.label, capacity: null })),
    }));
}

export function questionWithRole(def: ServingFormDefinition, role: IdentityRole): ServingQuestion {
  const q = allQuestions(def).find((x) => x.role === role);
  // Une définition validée a toujours ses six rôles.
  if (!q) throw new Error(`Rôle ${role} absent de la définition`);
  return q;
}

export type ApplicationIdentity = {
  firstName: string;
  lastName: string;
  birthDate: Date;
  phone: string | null;
  email: string | null;
};

/** Message affiché quand le candidat ne laisse aucun moyen de le joindre. */
export const CONTACT_REQUIRED = "Indique un téléphone ou une adresse e-mail pour qu'on puisse te joindre.";

/**
 * Valide les réponses d'un candidat (moteur de formulaires), applique la règle « au moins un
 * téléphone ou un email » et en tire l'identité recopiée dans les colonnes de la candidature.
 */
export function parseApplicationAnswers(
  def: ServingFormDefinition,
  raw: Record<string, unknown>
): { values: Record<string, AnswerValue>; identity: ApplicationIdentity } {
  const { values } = parseAnswers(flattenQuestions(def), raw);
  const get = (role: IdentityRole) => values.get(questionWithRole(def, role).key);
  const str = (role: IdentityRole) => {
    const v = get(role);
    return typeof v === "string" && v !== "" ? v : null;
  };

  const phone = str("phone");
  const email = str("email");
  if (!phone && !email) throw new ApiError(400, CONTACT_REQUIRED);

  const firstName = str("firstName");
  const lastName = str("lastName");
  const birthDay = str("birthDate");
  // Obligatoires par construction (rôles verrouillés) : garde défensive.
  if (!firstName || !lastName || !birthDay) throw new ApiError(400, "Prénom, nom et date de naissance sont obligatoires");

  for (const [role, value] of [
    ["firstName", firstName],
    ["lastName", lastName],
    ["phone", phone],
    ["email", email],
  ] as const) {
    if (value && value.length > IDENTITY_MAX_LENGTH[role]) {
      throw new ApiError(400, `« ${questionWithRole(def, role).label} » : ${IDENTITY_MAX_LENGTH[role]} caractères au plus`);
    }
  }

  return {
    values: Object.fromEntries(values),
    identity: { firstName, lastName, birthDate: new Date(`${birthDay}T00:00:00.000Z`), phone, email },
  };
}

