/**
 * Tranches d'âge de Koinonia (décision du 2026-12-06) : une seule définition, des bornes
 * explicites, partagées par la librairie (typologie de l'acheteur) et l'intégration (dossier
 * d'accueil). Chaque module garde ses propres codes en base ; seuls les noms et les bornes
 * viennent d'ici. Pur : sans import, utilisable côté serveur comme côté navigateur.
 *
 * Les rendez-vous pastoraux (`care`) gardent leurs tranches propres (18-20, 21-30…) : elles
 * répondent à une autre question et sont stockées en texte libre.
 */
export const AGE_BANDS = {
  under18: { name: "Jeune", range: "Moins de 18 ans" },
  youngAdult: { name: "Jeune adulte", range: "18–35 ans" },
  adult: { name: "Adulte", range: "35–65 ans" },
  senior: { name: "Senior", range: "Plus de 65 ans" },
} as const;
export type AgeBand = keyof typeof AGE_BANDS;

/** « Jeune adulte (18–35 ans) » : pour un choix où le nom aide (formulaire, fiche). */
export function ageBandLabel(band: AgeBand): string {
  const b = AGE_BANDS[band];
  return `${b.name} (${b.range.charAt(0).toLowerCase()}${b.range.slice(1)})`;
}
