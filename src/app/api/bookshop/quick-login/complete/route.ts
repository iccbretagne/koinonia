import { NextResponse } from "next/server";
import { ApiError, errorResponse } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { buildSessionForUser } from "@/lib/auth";
import { paths } from "@/lib/paths";
import { replaceSession } from "@/lib/session-login";
import { consumeQuickLogin, QUICK_LOGIN_SESSION_MS } from "@/modules/bookshop";
import { getBookshopAccess } from "@/modules/bookshop/auth";
import { current, limit } from "../../_shared";
import { clearQuickLoginCookie, readQuickLoginCookie } from "../_cookie";

export async function POST(request: Request) {
  try {
    const access = await current("sell");
    await limit(request, access);
    const cookie = readQuickLoginCookie(request);
    if (!cookie) throw new ApiError(409, "Connexion expirée : affichez un nouveau code");
    const { userId, churchId, previousUserId } = await consumeQuickLogin(cookie.id, cookie.secret);
    if (churchId !== access.churchId) throw new ApiError(409, "Connexion expirée : affichez un nouveau code");
    // Droits revérifiés au moment d'ouvrir la session : le vendeur doit toujours pouvoir vendre ici.
    const seller = await buildSessionForUser(userId);
    if (!seller || !(await getBookshopAccess(seller, churchId)).sell) throw new ApiError(409, "Ce compte ne peut plus tenir la caisse");

    const response = NextResponse.json({ redirect: paths.bookshop.caisse() });
    await replaceSession(request, response, userId, QUICK_LOGIN_SESSION_MS);
    clearQuickLoginCookie(response);
    await logAudit({ userId, churchId, action: "CREATE", entityType: "BookshopQuickLogin", entityId: cookie.id, details: { via: "qr", previousUserId } });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
