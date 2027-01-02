import type { Session } from "next-auth";
import { getAccountingPermissions } from "./permissions";

/**
 * Périmètre de lecture des demandes comptables dans une église :
 * - `null` : toutes les demandes (accounting:manage, ou consultation déléguée — spec 107) ;
 * - sinon, les départements dont il répond (`responsibleDepartmentIds`). Chacun voit en plus ses
 *   propres demandes.
 *
 * Toute liste ou lecture de demande/série passe par ce périmètre : un filtre fourni par
 * l'appelant (ex. `?departmentId=`) le restreint, il ne le remplace jamais.
 */
export async function getAccountingDepartmentScope(
  session: Session,
  churchId: string
): Promise<string[] | null> {
  const { permissions, delegatedReader } = await getAccountingPermissions(session, churchId);
  if (permissions.has("accounting:manage") || delegatedReader) return null;

  return responsibleDepartmentIds(session.user.id!, churchId);
}

/**
 * Départements dont une personne répond dans l'église : tous ceux des ministères qu'elle dirige
 * **et** ceux qui lui sont assignés (`user_departments`). Un Ministre aussi Responsable d'un
 * département d'un autre ministère garde les deux.
 */
export async function responsibleDepartmentIds(userId: string, churchId: string): Promise<string[]> {
  const { prisma } = await import("@/lib/prisma");
  const userRoles = await prisma.userChurchRole.findMany({
    where: { userId, churchId },
    include: { departments: { select: { departmentId: true } } },
  });
  const assigned = userRoles.flatMap((r) => r.departments.map((d) => d.departmentId));
  const ministryIds = userRoles.flatMap((r) => (r.ministryId ? [r.ministryId] : []));
  if (ministryIds.length === 0) return assigned;
  const depts = await prisma.department.findMany({ where: { ministryId: { in: ministryIds } }, select: { id: true } });
  return [...new Set([...depts.map((d) => d.id), ...assigned])];
}

/** Condition Prisma du périmètre : départements visibles OU demandes/séries de l'appelant. */
export function accountingScopeWhere(scope: string[] | null, userId: string) {
  return scope === null ? {} : { OR: [{ departmentId: { in: scope } }, { submittedById: userId }] };
}
