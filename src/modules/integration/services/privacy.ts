/**
 * Information sur les données du formulaire d'accueil (spec 094, RGPD art. 13). Texte simple :
 * l'affichage ne l'interprète jamais comme du HTML ni du Markdown.
 */
export const PRIVACY_RETENTION_MONTHS = 24;

export function buildDefaultPrivacyNotice(churchName: string, contactEmail: string | null): string {
  const contact = contactEmail
    ? `en écrivant à ${contactEmail}`
    : "auprès du secrétariat de l'église";
  return [
    `${churchName} traite les informations de ce formulaire (identité, coordonnées, adresse, situation à l'église) pour te contacter et organiser ton accueil.`,
    "Ces informations peuvent révéler une appartenance ou un intérêt religieux : elles sont traitées avec ton consentement explicite, que tu donnes en cochant la case ci-dessous.",
    "Seules les personnes de l'équipe d'accueil et d'intégration de l'église, et les responsables concernés par ta demande, y ont accès. Rien n'est transmis à l'extérieur sans ton accord.",
    `Elles sont conservées ${PRIVACY_RETENTION_MONTHS} mois sans activité, puis supprimées.`,
    `Tu peux demander l'accès, la rectification ou l'effacement de tes données ${contact}.`,
  ].join("\n\n");
}
