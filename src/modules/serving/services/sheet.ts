import { formatAddress, visibleQuestionIds, type AddressValue } from "@/lib/form-engine/conditions";
import { allQuestions, type ServingFormDefinition, type ServingQuestion } from "../form-schema";

/**
 * Fiche de candidature (spec 103) : modèle unique, calculé à partir de la version remplie et des
 * réponses, rendu à l'écran (PVS, département, « Mon profil ») et dans le PDF. Une fiche reçue ne
 * dépend que de sa version, jamais du formulaire en ligne.
 */

export const NOT_ANSWERED = "Non renseigné";

export type SheetItem = { label: string; value: string; wide: boolean };
export type SheetSection = { title: string; items: SheetItem[] };
export type ApplicationSheet = {
  firstName: string;
  lastName: string;
  /** Encart d'identité, à côté de la photo. */
  identity: SheetItem[];
  sections: SheetSection[];
};

export type SheetAudience = "app" | "pdf";

/** Sans réponse : « Non renseigné » pour un oui/non et un choix multiple, masquée sinon (spec 077). */
function emptyAs(q: ServingQuestion): "hide" | "notAnswered" {
  return q.sheet?.emptyAs ?? (q.type === "YES_NO" || q.type === "MULTIPLE_CHOICE" ? "notAnswered" : "hide");
}

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "UTC" });

/** Texte d'une réponse, ou null si elle est vide. */
export function answerText(q: ServingQuestion, value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  const label = (key: unknown) => q.choices?.find((c) => c.key === key)?.label ?? String(key);
  switch (q.type) {
    case "YES_NO":
      return typeof value === "boolean" ? (value ? "Oui" : "Non") : null;
    case "DATE":
      return typeof value === "string" ? day(value) : null;
    case "MULTIPLE_CHOICE":
      return Array.isArray(value) && value.length > 0 ? value.map(label).join(", ") : null;
    case "SINGLE_CHOICE":
    case "DROPDOWN":
      return label(value);
    case "ADDRESS":
      return typeof value === "object" && !Array.isArray(value) ? formatAddress(value as AddressValue) || null : null;
    default:
      return String(value);
  }
}

export function buildApplicationSheet(
  def: ServingFormDefinition,
  answers: Record<string, unknown>,
  audience: SheetAudience
): ApplicationSheet {
  const questions = allQuestions(def);
  const visible = visibleQuestionIds(
    questions.map((q, position) => ({
      id: q.key,
      position,
      conditionQuestionId: q.condition?.questionKey ?? null,
      conditionValue: q.condition?.value ?? null,
    })),
    answers
  );

  const item = (q: ServingQuestion): SheetItem | null => {
    // Le nom fait le titre de la fiche, la photo a sa place : ni l'un ni l'autre n'est un élément.
    if (q.role === "firstName" || q.role === "lastName" || q.type === "PHOTO") return null;
    if (!visible.has(q.key)) return null; // question non posée (condition fausse)
    if (audience === "pdf" && q.sheet?.pdf === false) return null;
    const text = answerText(q, answers[q.key]);
    const value = text ?? (emptyAs(q) === "notAnswered" ? NOT_ANSWERED : null);
    if (value === null) return null;
    return { label: q.sheet?.label || q.label, value, wide: q.sheet?.wide === true };
  };

  const identity: SheetItem[] = [];
  const sections: SheetSection[] = [];
  for (const section of def.sections) {
    const items: SheetItem[] = [];
    for (const q of section.questions) {
      const it = item(q);
      if (!it) continue;
      if (q.sheet?.placement === "identity") identity.push(it);
      else items.push(it);
    }
    if (items.length > 0) sections.push({ title: section.sheetTitle || section.title, items });
  }

  const text = (role: "firstName" | "lastName") => {
    const q = questions.find((x) => x.role === role);
    const v = q ? answers[q.key] : undefined;
    return typeof v === "string" ? v : "";
  };
  return { firstName: text("firstName"), lastName: text("lastName"), identity, sections };
}
