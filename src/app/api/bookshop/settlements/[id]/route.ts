import { errorResponse, successResponse } from "@/lib/api-utils";
import { deleteSettlement, settlementLink } from "@/modules/bookshop";
import { forObject, limit, userOf } from "../../_shared";
import { assertRemovable } from "../../_treasury";

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const link = await settlementLink(id);
    const access = await forObject(link?.churchId ?? null, "treasury", "Reversement introuvable");
    await limit(request, access);
    await assertRemovable(link!);
    await deleteSettlement(access.churchId, id, userOf(access));
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
