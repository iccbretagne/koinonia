import type { Session } from "next-auth";
import type { PrismaClient } from "@/generated/prisma/client";
import { getCurrentChurchId, requireAuth } from "@/lib/auth";
import { DEPT_FN } from "@/lib/department-functions";
import { forbiddenError } from "@/lib/forbidden";
import { ApiError } from "@/lib/errors";

type Db = Pick<PrismaClient, "department" | "memberUserLink" | "memberDepartment">;

export interface PortalAccess {
  /** Préparer : brouillon, images, aperçu. */
  edit: boolean;
  /** Publier et retirer. */
  publish: boolean;
}

const NONE: PortalAccess = { edit: false, publish: false };
const ALL: PortalAccess = { edit: true, publish: true };

async function defaultDb(): Promise<Db> {
  return (await import("@/lib/prisma")).prisma;
}

/**
 * Droits d'un compte sur le portail de `churchId`, résolus côté serveur à chaque appel :
 * `portal:publish` ou responsable (adjoint compris) d'un département `INTEGRATION` → préparer et
 * publier ; membre de ce département (fiche STAR liée) → préparer seulement. Le Ministre du
 * ministère qui le contient n'y gagne rien : les départements de sa session ne valent pas
 * appartenance à l'équipe.
 */
export async function getPortalAccess(session: Session, churchId: string, db?: Db): Promise<PortalAccess> {
  if (session.user.isSuperAdmin) return ALL;
  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  if (roles.length === 0) return NONE;
  const { rolePermissions } = await import("@/lib/registry");
  if (roles.some((r) => (rolePermissions[r.role] ?? []).includes("portal:publish"))) return ALL;

  db ??= await defaultDb();
  const departments = await db.department.findMany({ where: { function: DEPT_FN.INTEGRATION, ministry: { churchId } }, select: { id: true } });
  if (departments.length === 0) return NONE;
  const ids = departments.map((d) => d.id);
  const team = new Set(ids);
  const inTeam = (r: (typeof roles)[number]) => r.departments.some((d) => team.has(d.department.id));
  if (roles.some((r) => r.role === "DEPARTMENT_HEAD" && inTeam(r))) return ALL;

  const link = await db.memberUserLink.findUnique({ where: { userId_churchId: { userId: session.user.id, churchId } }, select: { memberId: true } });
  if (!link) return NONE;
  const count = await db.memberDepartment.count({ where: { memberId: link.memberId, departmentId: { in: ids } } });
  return count > 0 ? { edit: true, publish: false } : NONE;
}

/** Préparer le portail de `churchId`. Sans aucun droit : 404, l'écran n'existe pas pour ce compte. */
export async function requirePortalEdit(churchId: string) {
  const session = await requireAuth();
  const access = await getPortalAccess(session, churchId);
  if (!access.edit) throw new ApiError(404, "Portail introuvable");
  return { session, access };
}

/** Publier ou retirer : un membre de l'équipe qui ne publie pas reçoit un refus. */
export async function requirePortalPublish(churchId: string) {
  const result = await requirePortalEdit(churchId);
  if (!result.access.publish) throw forbiddenError();
  return result;
}

/** Église courante (contexte d'affichage) puis vérification des droits **dans** cette église. */
async function currentChurch(): Promise<string> {
  const churchId = await getCurrentChurchId(await requireAuth());
  if (!churchId) throw new ApiError(400, "Aucune église sélectionnée");
  return churchId;
}

export async function requireCurrentPortalEdit() {
  const churchId = await currentChurch();
  return { churchId, ...(await requirePortalEdit(churchId)) };
}

export async function requireCurrentPortalPublish() {
  const churchId = await currentChurch();
  return { churchId, ...(await requirePortalPublish(churchId)) };
}

/** Entrée « Portail d'accueil » visible. Faux si le module est désactivé ou en cas d'erreur de lecture. */
export async function isPortalVisible(session: Session, churchId: string | null | undefined): Promise<boolean> {
  if (!churchId) return false;
  const { registry } = await import("@/lib/registry");
  if (!registry.has("portal")) return false;
  return getPortalAccess(session, churchId).then((a) => a.edit, () => false);
}
