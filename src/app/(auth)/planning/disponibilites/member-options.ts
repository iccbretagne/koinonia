import { normalizeText } from "@/lib/text";

/**
 * Options de « Répondre pour… » : triées comme elles s'affichent (prénom puis nom), filtrées par
 * la recherche (prénom, nom, dans un ordre ou l'autre, sans accents). La fiche choisie reste
 * toujours dans la liste, même hors du filtre, pour que le sélecteur garde sa valeur.
 */
export function memberSelectOptions(
  members: readonly { id: string; firstName: string; lastName: string }[],
  query: string,
  selectedId: string | null,
): { value: string; label: string }[] {
  const q = normalizeText(query);
  return members
    .map((m) => ({ id: m.id, label: `${m.firstName} ${m.lastName}`, reversed: `${m.lastName} ${m.firstName}` }))
    .filter((m) => !q || m.id === selectedId || normalizeText(m.label).includes(q) || normalizeText(m.reversed).includes(q))
    .sort((a, b) => a.label.localeCompare(b.label, "fr", { sensitivity: "base" }))
    .map((m) => ({ value: m.id, label: m.label }));
}
