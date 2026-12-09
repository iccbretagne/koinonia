import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { getCurrentChurchId, requireAuth, requireChurchPermission } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { forbiddenError } from "@/lib/forbidden";
import type { JourneyEditor } from "./schemas";

export type IntegrationScope =
  | { scoped: false }
  | { scoped: true; familyIds: number[] };

/**
 * Une demande est-elle dans le périmètre de l'appelant ? Un périmètre restreint (berger /
 * co-berger) ne couvre que les demandes **affectées** à l'une de ses familles : une demande
 * encore sans famille relève de l'équipe intégration, comme dans la liste (`assignedFamilyId in
 * familyIds`, qui exclut `null`).
 */
export function isInIntegrationScope(scope: IntegrationScope, assignedFamilyId: number | null): boolean {
  return !scope.scoped || (assignedFamilyId !== null && scope.familyIds.includes(assignedFamilyId));
}

export async function isIntegrationMember(session: Session, churchId: string): Promise<boolean> {
  const userDeptIds = session.user.churchRoles
    .filter((r) => r.churchId === churchId)
    .flatMap((r) => r.departments.map((d) => d.department.id));
  if (userDeptIds.length === 0) return false;
  const count = await prisma.department.count({
    where: { function: "INTEGRATION", ministry: { churchId }, id: { in: userDeptIds } },
  });
  return count > 0;
}

export async function isMsdpMember(session: Session, churchId: string): Promise<boolean> {
  const userDeptIds = session.user.churchRoles
    .filter((r) => r.churchId === churchId)
    .flatMap((r) => r.departments.map((d) => d.department.id));
  if (userDeptIds.length === 0) return false;
  const count = await prisma.department.count({
    where: { function: "MSDP", ministry: { churchId }, id: { in: userDeptIds } },
  });
  return count > 0;
}

export async function requireIntegrationAccess(
  churchId: string
): Promise<{ session: Session; scope: IntegrationScope }> {
  const session = await requireAuth();
  if (session.user.isSuperAdmin) return { session, scope: { scoped: false } };

  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  if (roles.length === 0) throw forbiddenError();

  const { rolePermissions } = await import("@/lib/registry");
  const userPerms = new Set(roles.flatMap((r) => rolePermissions[r.role] ?? []));

  // Admin / Secrétaire → accès complet
  if (userPerms.has("integration:manage")) return { session, scope: { scoped: false } };

  // Équipe Intégration ou MSDP → accès complet (les routes API MSDP/parcours l'ouvrent déjà)
  if ((await isIntegrationMember(session, churchId)) || (await isMsdpMember(session, churchId)))
    return { session, scope: { scoped: false } };

  // Berger / co-berger → accès limité à leur(s) famille(s)
  const assignments = await prisma.familyLeaderAssignment.findMany({
    where: { churchId, userId: session.user.id! },
    select: { familyId: true },
  });
  if (assignments.length > 0)
    return { session, scope: { scoped: true, familyIds: assignments.map((a) => a.familyId) } };

  throw forbiddenError();
}

/**
 * Garde de l'export des demandes d'intégration : plus stricte que la consultation.
 *
 * Extraire des données personnelles hors de l'application n'est pas la même chose que les
 * consulter à l'écran (un fichier se transfère, s'oublie, ne se révoque pas). Un berger /
 * co-berger au périmètre restreint peut donc voir ses familles mais pas les exporter —
 * même principe que `discipleship:export` vs `discipleship:view`.
 */
export async function requireIntegrationExportAccess(
  churchId: string
): Promise<{ session: Session }> {
  return requireIntegrationFullAccess(churchId);
}

/**
 * Garde des dossiers « parcours » (`PersonJourney`) : coordonnées personnelles, création,
 * modification et suppression — un berger/co-berger au périmètre restreint (ses familles
 * uniquement) n'y a pas accès, contrairement aux dossiers d'accueil (spec 054/#583, défaut A2 de
 * `audit-rbac.md` — la garde était copiée trois fois avec le raccourci `members:manage`).
 */
export async function requireIntegrationFullAccess(
  churchId: string
): Promise<{ session: Session }> {
  const { session, scope } = await requireIntegrationAccess(churchId);
  if (scope.scoped) throw forbiddenError();
  return { session };
}

/**
 * Garde du réglage des délais de relance (spec 051) : plus stricte que la consultation.
 *
 * Réservée au Super Admin, à l'Admin/Secrétaire (`integration:manage`) et au responsable d'un
 * département de fonction `INTEGRATION` (rôle `DEPARTMENT_HEAD` rattaché à ce département).
 * Un simple membre de l'équipe ou un berger est refusé.
 */
export async function requireIntegrationSettingsAccess(
  churchId: string
): Promise<{ session: Session }> {
  const session = await requireAuth();
  if (session.user.isSuperAdmin) return { session };

  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  if (roles.length === 0) throw forbiddenError();

  const { rolePermissions } = await import("@/lib/registry");
  const userPerms = new Set(roles.flatMap((r) => rolePermissions[r.role] ?? []));
  if (userPerms.has("integration:manage")) return { session };

  const headDeptIds = roles
    .filter((r) => r.role === "DEPARTMENT_HEAD")
    .flatMap((r) => r.departments.map((d) => d.department.id));
  if (headDeptIds.length > 0) {
    const count = await prisma.department.count({
      where: { function: "INTEGRATION", ministry: { churchId }, id: { in: headDeptIds } },
    });
    if (count > 0) return { session };
  }

  throw forbiddenError();
}

/**
 * Suppression définitive d'une demande d'intégration (spec 057) — `integration:delete`
 * uniquement (Admin/Super Admin). La délégation équipe/berger de `requireIntegrationAccess` ne
 * s'applique pas : supprimer engage bien plus que traiter.
 */
export async function requireIntegrationDelete(churchId: string) {
  return requireChurchPermission("integration:delete", churchId);
}

/** Même règle que `requireIntegrationDelete`, sans lever — pour afficher ou non l'action. */
export async function canDeleteIntegrationRequest(session: Session, churchId: string): Promise<boolean> {
  if (session.user.isSuperAdmin) return true;
  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  const { rolePermissions } = await import("@/lib/registry");
  return roles.some((r) => (rolePermissions[r.role] ?? []).includes("integration:delete"));
}

// ─── Guide du conseiller (spec 094) ──────────────────────────────────────────

export interface GuideAccess {
  /** Lire la version publiée. */
  read: boolean;
  /** Rédiger, gérer les images et documents, publier. */
  edit: boolean;
}

/**
 * Droits d'un compte sur le guide de `churchId`, résolus à chaque appel : Super Admin,
 * `integration:manage` ou responsable (adjoint compris) d'un département `INTEGRATION` → rédiger ;
 * équipes `INTEGRATION` et `MSDP` (responsabilité ou fiche STAR liée), bergers et co-bergers →
 * lire seulement. Sans rôle dans l'église : rien.
 */
export async function getGuideAccess(session: Session, churchId: string): Promise<GuideAccess> {
  const all = { read: true, edit: true };
  const none = { read: false, edit: false };
  const reader = { read: true, edit: false };
  if (session.user.isSuperAdmin) return all;
  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  if (roles.length === 0) return none;
  const { rolePermissions } = await import("@/lib/registry");
  if (roles.some((r) => (rolePermissions[r.role] ?? []).includes("integration:manage"))) return all;

  const departments = await prisma.department.findMany({
    where: { function: { in: ["INTEGRATION", "MSDP"] }, ministry: { churchId } },
    select: { id: true, function: true },
  });
  const team = new Set(departments.map((d) => d.id));
  const integration = new Set(departments.filter((d) => d.function === "INTEGRATION").map((d) => d.id));
  if (roles.some((r) => r.role === "DEPARTMENT_HEAD" && r.departments.some((d) => integration.has(d.department.id)))) return all;
  // Responsable ou adjoint MSDP. Les départements de session d'un Ministre ne valent pas appartenance.
  if (roles.some((r) => r.role === "DEPARTMENT_HEAD" && r.departments.some((d) => team.has(d.department.id)))) return reader;

  if (team.size > 0) {
    const link = await prisma.memberUserLink.findUnique({ where: { userId_churchId: { userId: session.user.id!, churchId } }, select: { memberId: true } });
    if (link && (await prisma.memberDepartment.count({ where: { memberId: link.memberId, departmentId: { in: [...team] } } })) > 0) return reader;
  }
  return (await prisma.familyLeaderAssignment.count({ where: { churchId, userId: session.user.id! } })) > 0 ? reader : none;
}

/** Lire le guide de `churchId`. Sans droit : 404, l'écran n'existe pas pour ce compte. */
export async function requireGuideRead(churchId: string): Promise<{ session: Session; access: GuideAccess }> {
  const session = await requireAuth();
  const access = await getGuideAccess(session, churchId);
  if (!access.read) throw new ApiError(404, "Guide introuvable");
  return { session, access };
}

/** Rédiger et publier : un lecteur reçoit un refus, les autres un 404. */
export async function requireGuideEdit(churchId: string): Promise<{ session: Session; access: GuideAccess }> {
  const result = await requireGuideRead(churchId);
  if (!result.access.edit) throw forbiddenError();
  return result;
}

/** Église courante (contexte d'affichage), dans laquelle les droits sont ensuite vérifiés. */
async function guideChurch(): Promise<string> {
  const churchId = await getCurrentChurchId(await requireAuth());
  if (!churchId) throw new ApiError(400, "Aucune église sélectionnée");
  return churchId;
}

export async function requireCurrentGuideRead() {
  const churchId = await guideChurch();
  return { churchId, ...(await requireGuideRead(churchId)) };
}

export async function requireCurrentGuideEdit() {
  const churchId = await guideChurch();
  return { churchId, ...(await requireGuideEdit(churchId)) };
}

/** Entrée « Guide du conseiller » visible. Faux si le module est désactivé ou en cas d'erreur. */
export async function isGuideVisible(session: Session, churchId: string | null | undefined): Promise<boolean> {
  if (!churchId) return false;
  const { registry } = await import("@/lib/registry");
  if (!registry.has("integration")) return false;
  return getGuideAccess(session, churchId).then((a) => a.read, () => false);
}

// ─── Accueil et suivi à deux pistes (spec 100) ───────────────────────────────

/**
 * Appartenance à l'équipe d'une fonction de département : responsable ou adjoint
 * (`user_departments`) ou membre dont la fiche STAR est liée au compte — même règle que
 * l'équipe librairie ou navette (ADR-0014).
 */
export async function isFunctionTeamMember(
  session: Session,
  churchId: string,
  functions: readonly string[]
): Promise<boolean> {
  const departments = await prisma.department.findMany({
    where: { function: { in: [...functions] }, ministry: { churchId } },
    select: { id: true },
  });
  if (departments.length === 0) return false;
  const deptIds = new Set(departments.map((d) => d.id));
  const lead = session.user.churchRoles
    .filter((r) => r.churchId === churchId)
    .some((r) => r.departments.some((d) => deptIds.has(d.department.id)));
  if (lead) return true;
  const link = await prisma.memberUserLink.findUnique({
    where: { userId_churchId: { userId: session.user.id!, churchId } },
    select: { memberId: true },
  });
  if (!link) return false;
  const count = await prisma.memberDepartment.count({
    where: { memberId: link.memberId, departmentId: { in: [...deptIds] } },
  });
  return count > 0;
}

async function hasIntegrationManage(session: Session, churchId: string): Promise<boolean> {
  if (session.user.isSuperAdmin) return true;
  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  const { rolePermissions } = await import("@/lib/registry");
  return roles.some((r) => (rolePermissions[r.role] ?? []).includes("integration:manage"));
}

/**
 * Accès au suivi des arrivants pour cocher des jalons sans accès complet à l'intégration
 * (spec 100, 102) : `integration:manage` (Admin, Secrétaire), pôle formation, équipe MSDP. Le
 * référent MSDP en charge de la personne est ajouté par l'appelant (donnée du module `care`).
 */
export async function canEditTraining(session: Session, churchId: string): Promise<boolean> {
  if (await hasIntegrationManage(session, churchId)) return true;
  return isFunctionTeamMember(session, churchId, ["FORMATION", "MSDP"]);
}

/**
 * Équipes de l'appelant pour cocher les jalons du suivi (spec 102) : `manage` (tout jalon) et
 * équipes nommées dans le paramétrage. INTEGRATION = accès complet à l'intégration (équipe
 * Intégration ou MSDP), comme pour les jalons d'avant la spec 102. REFERENT est ajouté par
 * l'appelant, dossier par dossier (`isJourneyReferent`).
 */
export async function getJourneyRoles(session: Session, churchId: string): Promise<{ manage: boolean; teams: JourneyEditor[] }> {
  if (await hasIntegrationManage(session, churchId)) return { manage: true, teams: ["INTEGRATION", "FORMATION", "MSDP"] };
  const [integration, msdp, formation] = await Promise.all([
    isIntegrationMember(session, churchId),
    isMsdpMember(session, churchId),
    isFunctionTeamMember(session, churchId, ["FORMATION"]),
  ]);
  const teams: JourneyEditor[] = [];
  if (integration || msdp) teams.push("INTEGRATION");
  if (formation) teams.push("FORMATION");
  if (msdp) teams.push("MSDP");
  return { manage: false, teams };
}

/**
 * Accès d'équipe à l'accueil (spec 100) : `integration:manage`, équipe Intégration ou MSDP —
 * l'accueil du dimanche, la saisie rapide d'un nouveau converti et la supervision s'en servent.
 * `team` distingue l'équipe qui compte (Intégration) de celle qui ne fait que recevoir (MSDP).
 */
export async function getWelcomeAccess(session: Session, churchId: string): Promise<{
  manage: boolean;
  integration: boolean;
  msdp: boolean;
  integrationLead: boolean;
  msdpLead: boolean;
}> {
  const manage = await hasIntegrationManage(session, churchId);
  const [integration, msdp] = await Promise.all([
    isFunctionTeamMember(session, churchId, ["INTEGRATION"]),
    isFunctionTeamMember(session, churchId, ["MSDP"]),
  ]);
  const leadDeptIds = session.user.churchRoles
    .filter((r) => r.churchId === churchId && r.role === "DEPARTMENT_HEAD")
    .flatMap((r) => r.departments.map((d) => d.department.id));
  const leads = leadDeptIds.length
    ? await prisma.department.findMany({ where: { id: { in: leadDeptIds }, ministry: { churchId } }, select: { function: true } })
    : [];
  return {
    manage,
    integration,
    msdp,
    integrationLead: leads.some((d) => d.function === "INTEGRATION"),
    msdpLead: leads.some((d) => d.function === "MSDP"),
  };
}
