import type { Session } from "next-auth";
import { ApiError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth";
import { financeChurchFor, requireFinanceChurchId } from "@/lib/finance-access";
import { getAccountingPermissions } from "@/modules/accounting";
import { requireAccountingAccess } from "@/modules/accounting/auth";

/** Église affichée par l'espace Finances (spec 106), puis la permission comptable dans celle-ci. */
export async function requireDisplayedAccounting(permission: "accounting:view" | "accounting:manage") {
  const churchId = await requireFinanceChurchId(await requireAuth());
  const session = await requireAccountingAccess(permission, churchId);
  return { session, churchId };
}

/**
 * Permissions de l'appelant pour un objet identifié. L'église retenue est celle de l'objet si la
 * personne y est (église courante) ou en tient les comptes ; sinon l'église courante, et
 * l'appelant répond 404 en comparant.
 */
export async function accountingAccessFor(session: Session, objectChurchId: string | null | undefined) {
  const churchId = await financeChurchFor(session, objectChurchId);
  if (!churchId) throw new ApiError(400, "Aucune église sélectionnée");
  return { churchId, ...(await getAccountingPermissions(session, churchId)) };
}
