import type { Session } from "next-auth";
import { getAccountingPermissions } from "./permissions";

/**
 * Périmètre de lecture des demandes comptables dans une église :
 * - `null` : toutes les demandes (accounting:manage, ou consultation déléguée — spec 106) ;
 * - sinon, les départements visibles — ceux du ou des ministères d'un Ministre, ceux assignés
 *   (`user_departments`) pour les autres rôles. Chacun voit en plus ses propres demandes.
 *
 * Toute liste ou lecture de demande/série passe par ce périmètre : un filtre fourni par
 * l'appelant (ex. `?departmentId=`) le restreint, il ne le remplace jamais.
 */
export async function getAccountingDepartmentScope(
  session: Session,
  churchId: string
): Promise<string[] | null> {
  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId).map((r) => r.role);
  const { permissions, delegatedReader } = await getAccountingPermissions(session, churchId);
  if (permissions.has("accounting:manage") || delegatedReader) return null;

  const { prisma } = await import("@/lib/prisma");
  const userRoles = await prisma.userChurchRole.findMany({
    where: { userId: session.user.id!, churchId },
    include: { departments: { select: { departmentId: true } } },
  });

  if (roles.includes("MINISTER")) {
    const ministryIds = userRoles.map((r) => r.ministryId).filter(Boolean) as string[];
    if (ministryIds.length === 0) return [];
    const depts = await prisma.department.findMany({
      where: { ministryId: { in: ministryIds } },
      select: { id: true },
    });
    return depts.map((d) => d.id);
  }
  return userRoles.flatMap((r) => r.departments.map((d) => d.departmentId));
}

/** Condition Prisma du périmètre : départements visibles OU demandes/séries de l'appelant. */
export function accountingScopeWhere(scope: string[] | null, userId: string) {
  return scope === null ? {} : { OR: [{ departmentId: { in: scope } }, { submittedById: userId }] };
}
