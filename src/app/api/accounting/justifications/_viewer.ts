import { requireAuth } from "@/lib/auth";
import { requireFinanceChurchId } from "@/lib/finance-access";
import { ApiError } from "@/lib/api-utils";
import { getAccountingDepartmentScope, getAccountingPermissions, type JustificationViewer } from "@/modules/accounting";
import { accountingAccessFor } from "../_access";

/**
 * Lecteur des justificatifs (spec 078) : la compta voit tout, les autres voient leurs demandes et
 * celles de leur périmètre comptable. Église affichée par l'espace Finances, ou celle de l'objet
 * (`objectChurchId`) quand la route en désigne un (spec 107). Aucune permission nouvelle.
 */
export async function requireJustificationViewer(objectChurchId?: string | null): Promise<JustificationViewer> {
  const session = await requireAuth();
  const churchId =
    objectChurchId === undefined
      ? await requireFinanceChurchId(session)
      : (await accountingAccessFor(session, objectChurchId)).churchId;
  const { permissions: perms } = await getAccountingPermissions(session, churchId);
  if (!["accounting:view", "accounting:submit", "accounting:manage"].some((p) => perms.has(p))) {
    throw new ApiError(403, "Accès refusé");
  }
  return {
    userId: session.user.id!,
    churchId,
    manage: perms.has("accounting:manage"),
    scope: await getAccountingDepartmentScope(session, churchId),
  };
}
