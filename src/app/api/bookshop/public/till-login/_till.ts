/** Poste de caisse présenté par l'ordinateur (lien de démarrage, ADR-0037), sous débit limité par adresse. */
import { ApiError } from "@/lib/api-utils";
import { getClientIp, requireRateLimit } from "@/lib/rate-limit";
import { tillByKey } from "@/modules/bookshop";
import { readTillCookie } from "../../quick-login/_cookie";

export async function requireTill(request: Request, max: number) {
  requireRateLimit(request, { prefix: `bookshop-till:${getClientIp(request)}`, windowMs: 60_000, max });
  const cookie = readTillCookie(request.headers.get("cookie"));
  const till = cookie ? await tillByKey(cookie.id, cookie.secret) : null;
  // Même réponse qu'une adresse inconnue : le lien ne révèle rien sur un ordinateur non enregistré.
  if (!till) throw new ApiError(404, "Ce poste n'est pas enregistré comme caisse");
  return till;
}
