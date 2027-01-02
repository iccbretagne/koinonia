import type { RequestType } from "@/generated/prisma/client";

/**
 * Constantes pour les fonctions de département.
 *
 * Les fonctions "système" ont un comportement codé en dur (routage des annonces,
 * dashboards spécialisés). Les fonctions personnalisées sont de simples labels
 * assignés par l'admin d'église.
 */

export const DEPT_FN = {
  SECRETARIAT: "SECRETARIAT",
  COMMUNICATION: "COMMUNICATION",
  PRODUCTION_MEDIA: "PRODUCTION_MEDIA",
  PROTOCOLE: "PROTOCOLE",
  INTEGRATION: "INTEGRATION",
  MSDP: "MSDP",
  SECURITE: "SECURITE",
  ENTRETIEN: "ENTRETIEN",
  MODERATION: "MODERATION",
  CAPTATION_AUDIO: "CAPTATION_AUDIO",
  PHOTOS: "PHOTOS",
  NAVETTE: "NAVETTE",
  VIE_DES_STAR: "VIE_DES_STAR",
  LIBRAIRIE: "LIBRAIRIE",
  FORMATION: "FORMATION",
} as const;

export type DeptFunction = (typeof DEPT_FN)[keyof typeof DEPT_FN];

/**
 * Libellés français des fonctions "système" — utilisés quand une fonction n'a aucun
 * département configuré (spec 046).
 */
export const DEPT_FN_LABEL: Record<DeptFunction, string> = {
  SECRETARIAT: "Secrétariat",
  COMMUNICATION: "Communication",
  PRODUCTION_MEDIA: "Production Média",
  PROTOCOLE: "Protocole",
  INTEGRATION: "Intégration",
  MSDP: "Soins Pastoraux (MSDP)",
  SECURITE: "Sécurité",
  ENTRETIEN: "Entretien",
  MODERATION: "Modération",
  CAPTATION_AUDIO: "Captation Audio",
  PHOTOS: "Photos",
  NAVETTE: "Navette",
  VIE_DES_STAR: "Vie des STAR (PVS)",
  LIBRAIRIE: "Librairie",
  FORMATION: "Pôle formation",
};

/**
 * Fonctions dont la simple **appartenance** au département (fiche STAR liée) ouvre des droits :
 * dossiers de personnes, caisse, navette, captation, médias… Qui change l'email d'une telle fiche,
 * ou y lie un compte, décide donc de qui entre dans l'équipe (`assertCanLinkAccountToMember`,
 * `@/lib/member-scope`).
 */
export const TEAM_ACCESS_FUNCTIONS: readonly DeptFunction[] = [
  DEPT_FN.SECRETARIAT,
  DEPT_FN.COMMUNICATION,
  DEPT_FN.PRODUCTION_MEDIA,
  DEPT_FN.PHOTOS,
  DEPT_FN.PROTOCOLE,
  DEPT_FN.INTEGRATION,
  DEPT_FN.MSDP,
  DEPT_FN.CAPTATION_AUDIO,
  DEPT_FN.NAVETTE,
  DEPT_FN.VIE_DES_STAR,
  DEPT_FN.LIBRAIRIE,
  DEPT_FN.FORMATION,
];

/**
 * Parmi elles, celles qui ouvrent des dossiers de personnes : la liaison d'un compte y est
 * toujours validée par quelqu'un, jamais faite seul par correspondance d'email.
 */
export const PERSONAL_DATA_FUNCTIONS: readonly DeptFunction[] = [
  DEPT_FN.SECRETARIAT,
  DEPT_FN.INTEGRATION,
  DEPT_FN.MSDP,
  DEPT_FN.VIE_DES_STAR,
  DEPT_FN.FORMATION,
];

/**
 * Fonctions que seul un détenteur d'`access:admins` donne ou retire à un département : dossiers de
 * personnes, et équipes qui tiennent de l'argent (navette, caisse de la librairie). Les autres
 * restent réglées avec `events:manage`.
 */
export const ADMIN_ONLY_FUNCTIONS: readonly DeptFunction[] = [
  ...PERSONAL_DATA_FUNCTIONS,
  DEPT_FN.NAVETTE,
  DEPT_FN.LIBRAIRIE,
];

export function isAdminOnlyFunction(fn: string | null): boolean {
  return fn !== null && (ADMIN_ONLY_FUNCTIONS as readonly string[]).includes(fn);
}

/**
 * Fonction de département destinataire de chaque type de demande (spec 046) — routage
 * indépendant du nombre de départements qui la portent : une demande "suit la fonction",
 * pas un département assigné à sa création.
 */
export const REQUEST_TYPE_FUNCTION: Record<RequestType, DeptFunction> = {
  VISUEL: DEPT_FN.PRODUCTION_MEDIA,
  RESEAUX_SOCIAUX: DEPT_FN.COMMUNICATION,
  DIFFUSION_INTERNE: DEPT_FN.SECRETARIAT,
  AJOUT_EVENEMENT: DEPT_FN.SECRETARIAT,
  MODIFICATION_EVENEMENT: DEPT_FN.SECRETARIAT,
  ANNULATION_EVENEMENT: DEPT_FN.SECRETARIAT,
  MODIFICATION_PLANNING: DEPT_FN.SECRETARIAT,
  DEMANDE_ACCES: DEPT_FN.SECRETARIAT,
};

export function functionForRequestType(type: RequestType): DeptFunction {
  return REQUEST_TYPE_FUNCTION[type];
}

/**
 * Types de demande dont la fonction destinataire est `fn` — utilisé par les dashboards
 * (Secrétariat, Média, Communication) pour filtrer `Request.type` au lieu de l'ancien
 * `assignedDeptId` (spec 046).
 */
export function requestTypesForFunction(fn: DeptFunction): RequestType[] {
  return (Object.keys(REQUEST_TYPE_FUNCTION) as RequestType[]).filter(
    (type) => REQUEST_TYPE_FUNCTION[type] === fn
  );
}

/**
 * Texte du destinataire affiché au demandeur (spec 046) : le nom du département s'il n'y
 * en a qu'un (identique à l'affichage d'avant cette feature), les noms triés séparés par
 * une virgule s'il y en a plusieurs, ou la fonction marquée non configurée s'il n'y en a
 * aucun.
 */
export function formatAssignedDepts(fn: DeptFunction, depts: { name: string }[]): string {
  if (depts.length === 0) return `${DEPT_FN_LABEL[fn]} (non configuré)`;
  return depts
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b))
    .join(", ");
}
