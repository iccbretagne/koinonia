import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { revokeTill, tillChurchId } from "@/modules/bookshop";
import { forObject, limit, userOf } from "../../_shared";
import { clearTillCookie, readTillCookie } from "../../quick-login/_cookie";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await forObject(await tillChurchId(id), "manage", "Poste introuvable");
    await limit(request, access);
    await revokeTill(access.churchId, id, userOf(access));
    await logAudit({ userId: userOf(access), churchId: access.churchId, action: "DELETE", entityType: "BookshopTill", entityId: id });
    const response = NextResponse.json({ ok: true });
    if (readTillCookie(request.headers.get("cookie"))?.id === id) clearTillCookie(response);
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
