/**
 * Dernière étape commune de la connexion rapide (ADR-0037) : le code confirmé est consommé, le
 * droit du vendeur revérifié, et l'ordinateur reçoit une session de 12 h à son nom.
 */
import { NextResponse } from "next/server";
import { ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { buildSessionForUser } from "@/lib/auth";
import { paths } from "@/lib/paths";
import { replaceSession } from "@/lib/session-login";
import { consumeQuickLogin, QUICK_LOGIN_SESSION_MS } from "@/modules/bookshop";
import { getBookshopAccess } from "@/modules/bookshop/auth";
import { clearQuickLoginCookie, readQuickLoginCookie } from "./_cookie";

const EXPIRED = "Connexion expirée : affichez un nouveau code";

/**
 * `expected` : l'église de la caisse (et, au lien de démarrage, le poste) dont le code doit venir —
 * un code d'ailleurs, même confirmé, n'ouvre rien ici.
 */
export async function openSellerSession(request: Request, expected: { churchId: string; tillId?: string }) {
  const cookie = readQuickLoginCookie(request);
  if (!cookie) throw new ApiError(409, EXPIRED);
  const consumed = await consumeQuickLogin(cookie.id, cookie.secret);
  if (consumed.churchId !== expected.churchId || (expected.tillId && consumed.tillId !== expected.tillId)) throw new ApiError(409, EXPIRED);
  const seller = await buildSessionForUser(consumed.userId);
  if (!seller || !(await getBookshopAccess(seller, consumed.churchId)).sell) throw new ApiError(409, "Ce compte ne peut plus tenir la caisse");

  const response = NextResponse.json({ redirect: paths.bookshop.caisse() });
  await replaceSession(request, response, consumed.userId, QUICK_LOGIN_SESSION_MS);
  clearQuickLoginCookie(response);
  await logAudit({
    userId: consumed.userId,
    churchId: consumed.churchId,
    action: "CREATE",
    entityType: "BookshopQuickLogin",
    entityId: cookie.id,
    details: { via: "qr", previousUserId: consumed.previousUserId, tillId: consumed.tillId },
  });
  return response;
}
