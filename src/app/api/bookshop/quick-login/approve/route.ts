import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { approveQuickLogin, quickLoginByToken } from "@/modules/bookshop";
import { forObject, limit, userOf } from "../../_shared";
import { approveSchema } from "./contract";

export async function POST(request: Request) {
  try {
    const { token } = approveSchema.parse(await request.json());
    const found = await quickLoginByToken(token);
    // L'église qui fait foi est celle du code, jamais le contexte du téléphone.
    const access = await forObject(found?.churchId ?? null, "sell", "Code inconnu");
    // Une caisse déjà ouverte ne confirme pas la suivante : il faut le téléphone du vendeur.
    if (access.session.till) throw new ApiError(403, "Confirmez depuis votre téléphone, connecté à Koinonia");
    await limit(request, access);
    await approveQuickLogin(token, userOf(access));
    await logAudit({ userId: userOf(access), churchId: access.churchId, action: "UPDATE", entityType: "BookshopQuickLogin", entityId: found!.id, details: { approved: true } });
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
