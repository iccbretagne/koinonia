import type { Session } from "next-auth";
import { requireChurchPermission } from "@/lib/auth";
import { isForbiddenError } from "@/lib/forbidden";
import { getAccountingPermissions } from "./services/permissions";

/**
 * Garde des écrans et routes de la comptabilité (spec 107, ADR-0040) : la permission dans
 * `churchId` par un rôle (Super Admin et lecture pastorale compris, comme
 * `requireChurchPermission`), ou par une délégation de pilotage financier.
 *
 * Tout contrôle de `accounting:view`, `accounting:stats` ou `accounting:manage` passe par ici ou par
 * `getAccountingPermissions` ; `accounting-guard.test.ts` refuse un `requireChurchPermission`
 * direct. `accounting:submit` n'est pas délégable et garde la garde commune.
 */
export async function requireAccountingAccess(
  permission: "accounting:view" | "accounting:stats" | "accounting:manage",
  churchId: string
): Promise<Session> {
  try {
    return await requireChurchPermission(permission, churchId);
  } catch (error) {
    if (!isForbiddenError(error)) throw error;
    const { requireAuth } = await import("@/lib/auth");
    const session = await requireAuth();
    if ((await getAccountingPermissions(session, churchId)).permissions.has(permission)) return session;
    throw error;
  }
}
