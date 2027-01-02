import type { Session } from "next-auth";
import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { hasChurchPermission, requireAuth } from "@/lib/auth";
import { loadLiveDelegation, revokeDelegation, updateDelegation } from "@/modules/finance-delegation";
import { updateSchema } from "@/modules/finance-delegation/schemas";

type Params = { params: Promise<{ id: string }> };

/** Côté(s) que l'appelant administre ; aucun : 404, l'existence n'est pas révélée. */
async function sidesOf(session: Session, id: string) {
  const row = await loadLiveDelegation(id);
  const owner = await hasChurchPermission(session, "church:settings", row.ownerChurchId);
  const delegate = !!row.delegateChurchId && (await hasChurchPermission(session, "church:settings", row.delegateChurchId));
  if (!owner && !delegate) throw new ApiError(404, "Délégation introuvable");
  return { owner, delegate };
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const sides = await sidesOf(session, id);
    const input = updateSchema.parse(await request.json());
    if (input.capabilities && !sides.owner) throw new ApiError(403, "Seule l'église qui confie ses comptes en choisit les droits");
    if (input.people && !sides.delegate) throw new ApiError(403, "Seule l'église qui pilote choisit les personnes");
    await updateDelegation(id, input, session.user.id!);
    return successResponse({ updated: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    await sidesOf(session, id);
    await revokeDelegation(id, session.user.id!);
    return successResponse({ revoked: true });
  } catch (error) {
    return errorResponse(error);
  }
}
