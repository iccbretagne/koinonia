import type { Session } from "next-auth";
import { ApiError } from "@/lib/api-utils";

/**
 * Ministères dont l'appelant gère les départements dans cette église (après vérification de
 * `departments:manage`) : `null` pour un Super Admin ou un Admin, sans restriction — y compris
 * s'il est aussi Ministre ou Responsable, le droit le plus large l'emporte ; sinon les ministères
 * de ses rôles Ministre. Même règle pour les écrans et les routes.
 */
export function managedMinistryIds(session: Session, churchId: string): string[] | null {
  const churchRoles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  if (session.user.isSuperAdmin || churchRoles.some((r) => r.role === "SUPER_ADMIN" || r.role === "ADMIN")) return null;
  return churchRoles.filter((r) => r.role === "MINISTER" && r.ministryId).map((r) => r.ministryId as string);
}

/** Créer, renommer ou supprimer un ministère : Super Admin et Admin, comme l'écran le propose. */
export function assertCanManageMinistries(session: Session, churchId: string): void {
  if (managedMinistryIds(session, churchId) !== null) {
    throw new ApiError(403, "La gestion des ministères est réservée à l'administration de l'église");
  }
}
