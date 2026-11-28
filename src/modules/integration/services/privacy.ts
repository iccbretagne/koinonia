/**
 * Information sur les données du formulaire d'accueil (spec 094, RGPD art. 13). Texte simple :
 * l'affichage ne l'interprète jamais comme du HTML ni du Markdown. Aucune adresse email n'y est
 * publiée (le champ du secrétariat est interne) : l'église peut ajouter un contact dans son texte.
 */
export const PRIVACY_RETENTION_MONTHS = 24;

export function buildDefaultPrivacyNotice(churchName: string): string {
  return [
    `${churchName} traite les informations de ce formulaire pour te contacter et organiser ton accueil : identité, email, téléphone, âge, situation à l'église, adresse si tu en saisis une, et, si tu les renseignes, ton appel au salut et ton message de soin pastoral.`,
    "Ces informations peuvent révéler une appartenance ou un intérêt religieux : elles sont traitées avec ton consentement explicite, que tu donnes en cochant la case ci-dessous.",
    "Seules les personnes de l'équipe d'accueil et d'intégration de l'église, et les responsables concernés par ta demande, y ont accès.",
    `Elles sont conservées ${PRIVACY_RETENTION_MONTHS} mois sans activité. Cette durée ne déclenche pas de suppression automatique : tu peux demander à tout moment leur suppression.`,
    "Si tu saisis une adresse, elle est transmise au service public d'adresses (api-adresse.data.gouv.fr) pour te proposer une famille proche. Une vérification anti-robots Cloudflare protège le formulaire.",
    "Tu peux demander l'accès, la rectification ou l'effacement de tes données auprès du secrétariat de l'église : contacte-le.",
  ].join("\n\n");
}
