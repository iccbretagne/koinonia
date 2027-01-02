import { RESPONSIBILITY_ORDER, type ResponsibilityKey } from "./responsibilities";

/**
 * Ordre et visibilité des blocs de l'Accueil 2.0 (spec 108) : un modèle par rôle, réglé par
 * l'administration, puis l'ajustement de chacun. Fonctions pures. Masquer un bloc ne retire aucun
 * écran : il reste au menu et dans la recherche ; « À faire » n'est jamais masqué.
 */

export interface HomeLayout {
  readonly order: readonly ResponsibilityKey[];
  readonly hidden: readonly ResponsibilityKey[];
}

const KNOWN: ReadonlySet<string> = new Set(RESPONSIBILITY_ORDER);

/** Lecture tolérante d'un réglage stocké : clés inconnues et doublons ignorés. */
export function parseHomeLayout(raw: unknown): HomeLayout | null {
  if (typeof raw !== "object" || raw === null) return null;
  const pick = (v: unknown): ResponsibilityKey[] =>
    Array.isArray(v) ? [...new Set(v.filter((k): k is ResponsibilityKey => typeof k === "string" && KNOWN.has(k)))] : [];
  const { order, hidden } = raw as { order?: unknown; hidden?: unknown };
  return { order: pick(order), hidden: pick(hidden) };
}

/** Ordre complet : celui du réglage, puis les blocs qu'il ne connaît pas, à leur place habituelle. */
function fullOrder(order: readonly ResponsibilityKey[]): ResponsibilityKey[] {
  return [...order, ...RESPONSIBILITY_ORDER.filter((k) => !order.includes(k))];
}

/**
 * Modèle d'une personne à plusieurs rôles : l'ordre du premier rôle qui en a un (rôle principal
 * d'abord) ; un bloc n'est masqué que si **tous** ses rôles le masquent, sinon une responsabilité
 * disparaîtrait à cause d'une autre.
 */
export function mergeRoleLayouts(models: readonly (HomeLayout | null)[]): HomeLayout {
  const first = models.find((m) => m !== null);
  const hidden =
    models.length > 0 && models.every((m) => m !== null)
      ? RESPONSIBILITY_ORDER.filter((k) => models.every((m) => m!.hidden.includes(k)))
      : [];
  return { order: fullOrder(first?.order ?? []), hidden };
}

/** Réglage effectif : celui de la personne s'il existe, sinon le modèle de ses rôles. */
export function effectiveHomeLayout(roleModels: readonly (HomeLayout | null)[], own: HomeLayout | null): HomeLayout {
  return own ? { order: fullOrder(own.order), hidden: own.hidden } : mergeRoleLayouts(roleModels);
}
