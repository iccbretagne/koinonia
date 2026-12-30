import type { Role } from "@/generated/prisma/client";

/**
 * Source unique des libellés, descriptions et catégories de rôle — remplace les tables locales
 * recopiées dans `GuideContent.tsx`, `AccessClient.tsx`, `UsersClient.tsx`,
 * `LinkRequestsClient.tsx`, `NoAccessClient.tsx`, `RequestForm.tsx` (spec 054, critère « même
 * libellé partout »). Constantes pures : aucun import serveur, utilisables depuis un composant
 * client.
 */

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  SECRETARY: "Secrétaire",
  MINISTER: "Ministre",
  DEPARTMENT_HEAD: "Responsable de département",
  DISCIPLE_MAKER: "Faiseur de disciples",
  REPORTER: "Reporter",
  STAR: "STAR",
  PASTORAL_CARE_REFERENT: "Référent soins pastoraux",
  ACCOUNTANT: "Comptable",
};

/** Libellé court, pour les tableaux étroits — identique à `ROLE_LABELS` sauf mention contraire. */
export const ROLE_SHORT_LABELS: Record<Role, string> = {
  ...ROLE_LABELS,
  DEPARTMENT_HEAD: "Resp. département",
  PASTORAL_CARE_REFERENT: "Référent",
};

/** Phrase affichée à l'attribution d'un rôle (spec 054, critère d'acceptation). */
export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  SUPER_ADMIN: "Accès complet à toutes les églises de la plateforme.",
  ADMIN: "Gestion complète d'une église : planning, membres, événements, accès, discipolat, comptes rendus.",
  SECRETARY: "Vision globale en lecture, gestion des événements, des accès, du discipolat et des comptes rendus — bras droit de l'Admin.",
  MINISTER: "Gestion du planning et des membres pour les départements de son ministère ; attribue les rôles rattachables (Resp. département, STAR) dans son ministère.",
  DEPARTMENT_HEAD: "Gestion du planning et des membres pour ses départements assignés. Accès au discipolat.",
  DISCIPLE_MAKER: "Suivi de ses disciples et de leur lignée dans le discipolat.",
  REPORTER: "Saisie et consultation des comptes rendus d'événements et de leurs statistiques.",
  STAR: "Membre actif d'un département : planning personnel, absences, demandes internes.",
  PASTORAL_CARE_REFERENT: "Qualifie et affecte les demandes de rendez-vous pastoral et les suivis de nouveaux convertis.",
  ACCOUNTANT: "Traite les demandes financières (validation, rejet, saisie des paiements) et consulte les statistiques comptables.",
};

/** Regroupement pour la fiche personne et la vue par rôle (spec 054). */
export type RoleCategory = "administration" | "responsabilite" | "fonction" | "membre";

export const ROLE_CATEGORY: Record<Role, RoleCategory> = {
  SUPER_ADMIN: "administration",
  ADMIN: "administration",
  SECRETARY: "administration",
  MINISTER: "responsabilite",
  DEPARTMENT_HEAD: "responsabilite",
  DISCIPLE_MAKER: "fonction",
  REPORTER: "fonction",
  PASTORAL_CARE_REFERENT: "fonction",
  ACCOUNTANT: "fonction",
  STAR: "membre",
};

export const ROLE_CATEGORY_LABELS: Record<RoleCategory, string> = {
  administration: "Administration de l'église",
  responsabilite: "Responsabilité sur un périmètre",
  fonction: "Fonction spécialisée",
  membre: "Membre",
};

/**
 * Rôles rattachables à un ministère ou un département — les seuls qu'un Ministre au périmètre
 * restreint peut attribuer/retirer (spec 031, issue #467 ; repris ici pour rester la seule
 * source, y compris pour la fiche personne et la vue par rôle de la spec 054).
 */
export const ASSIGNABLE_BY_MINISTER: readonly Role[] = ["MINISTER", "DEPARTMENT_HEAD", "STAR"];

/**
 * Rôles qu'`access:manage` ne suffit pas à attribuer ni à retirer : Super Admin (réservé au
 * Super Admin), Admin, Secrétaire, Comptable et Référent soins pastoraux (permission
 * `access:admins` dans l'église — voir `canGrantRole`). Ces deux derniers ouvrent des domaines
 * que le Secrétaire n'a pas lui-même (trésorerie, qualification pastorale) : personne n'attribue
 * un droit qu'il ne détient pas.
 */
export const PRIVILEGED_ROLES: readonly Role[] = [
  "SUPER_ADMIN",
  "ADMIN",
  "SECRETARY",
  "ACCOUNTANT",
  "PASTORAL_CARE_REFERENT",
];

/**
 * L'appelant, qui a déjà `access:manage` dans l'église, peut-il attribuer ou retirer ce rôle ?
 * Super Admin : seulement par un Super Admin. Les autres `PRIVILEGED_ROLES` : par un Super Admin ou un
 * détenteur d'`access:admins` dans l'église (un Admin). Les autres rôles : oui.
 */
export function canGrantRole(
  role: Role,
  caller: { readonly isSuperAdmin: boolean; readonly canGrantChurchAdmins: boolean }
): boolean {
  if (role === "SUPER_ADMIN") return caller.isSuperAdmin;
  if (PRIVILEGED_ROLES.includes(role)) return caller.isSuperAdmin || caller.canGrantChurchAdmins;
  return true;
}

export const ALL_ROLES: readonly Role[] = [
  "SUPER_ADMIN",
  "ADMIN",
  "SECRETARY",
  "MINISTER",
  "DEPARTMENT_HEAD",
  "DISCIPLE_MAKER",
  "REPORTER",
  "STAR",
  "PASTORAL_CARE_REFERENT",
  "ACCOUNTANT",
];

/**
 * Ordre de priorité du **rôle principal** (spec 092) : le premier rôle de l'église courante
 * dans cet ordre, quel que soit l'ordre de création des rôles. Le Super Admin prend le rang de
 * l'Admin.
 */
export const PRIMARY_ROLE_ORDER: readonly Role[] = [
  "SUPER_ADMIN",
  "ADMIN",
  "SECRETARY",
  "ACCOUNTANT",
  "PASTORAL_CARE_REFERENT",
  "MINISTER",
  "DEPARTMENT_HEAD",
  "REPORTER",
  "DISCIPLE_MAKER",
  "STAR",
];

/**
 * Rôle principal dans l'église courante — **présentation seule** (barre du bas, visite guidée,
 * profil par défaut du guide) : il ne donne ni ne retire aucun droit, les permissions restant
 * calculées sur l'ensemble des rôles (`rolePermissions`). Le rôle Secrétaire virtuel (équipe
 * Secrétariat) compte comme un rôle réel. Sans rôle dans l'église (pasteur seul) : `STAR`.
 */
export function primaryRole(
  churchRoles: readonly { readonly churchId: string; readonly role: Role }[],
  churchId: string | null | undefined,
  isSuperAdmin: boolean
): Role {
  return rolesByPriority(churchRoles, churchId, isSuperAdmin)[0] ?? "STAR";
}

/**
 * Rôles tenus dans l'église courante, dans l'ordre de `PRIMARY_ROLE_ORDER` (le premier est le
 * rôle principal). Le Super Admin passe en tête. Présentation seule (raccourcis de l'Accueil,
 * spec 093).
 */
export function rolesByPriority(
  churchRoles: readonly { readonly churchId: string; readonly role: Role }[],
  churchId: string | null | undefined,
  isSuperAdmin: boolean
): Role[] {
  const held = new Set(churchRoles.filter((r) => r.churchId === churchId).map((r) => r.role));
  if (isSuperAdmin) held.add("SUPER_ADMIN");
  return PRIMARY_ROLE_ORDER.filter((r) => held.has(r));
}
