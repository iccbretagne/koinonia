/**
 * Ouvrir une session Koinonia sans passer par Google (connexion rapide à la caisse, ADR-0037).
 *
 * Les sessions sont en base (stratégie « database » d'Auth.js, `PrismaAdapter`) : une ligne
 * `Session` et le cookie qui porte son jeton suffisent, exactement comme après une connexion
 * Google — c'est déjà ce que fait la connexion de développement (`/api/auth/dev-login`). Aucun
 * fournisseur Credentials n'est ajouté : il imposerait des sessions JWT à toute l'application.
 */
import { randomUUID } from "node:crypto";
import type { NextResponse } from "next/server";
import { cookieValue } from "./cookies";
import { prisma } from "./prisma";
import { TILL_SCOPE } from "./till-session";

const PLAIN = "authjs.session-token";
const SECURE = "__Secure-authjs.session-token";

/**
 * Nom du cookie de session à poser : celui que l'appareil porte déjà (Auth.js l'a choisi), sinon
 * le nom sécurisé en HTTPS (`__Secure-` exige l'attribut `Secure`).
 */
export function sessionCookieFor(request: Request): { name: string; secure: boolean; current: string | null } {
  const header = request.headers.get("cookie") ?? "";
  const secureValue = cookieValue(header, SECURE);
  if (secureValue) return { name: SECURE, secure: true, current: secureValue };
  const plainValue = cookieValue(header, PLAIN);
  if (plainValue) return { name: PLAIN, secure: false, current: plainValue };
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? new URL(request.url).protocol.replace(":", "");
  return proto === "https" ? { name: SECURE, secure: true, current: null } : { name: PLAIN, secure: false, current: null };
}

/**
 * Remplace la session de l'appareil par une session **de caisse** de `userId` (librairie seule,
 * échéance fixe — `@/lib/till-session`) : la session en cours (celle du
 * vendeur précédent) est supprimée en base, une nouvelle est créée et son cookie posé.
 */
export async function replaceSession(request: Request, response: NextResponse, userId: string, maxAgeMs: number) {
  const cookie = sessionCookieFor(request);
  if (cookie.current) await prisma.session.deleteMany({ where: { sessionToken: cookie.current } });
  const sessionToken = randomUUID();
  const expires = new Date(Date.now() + maxAgeMs);
  await prisma.session.create({ data: { sessionToken, userId, expires, scope: TILL_SCOPE } });
  response.cookies.set(cookie.name, sessionToken, { httpOnly: true, sameSite: "lax", path: "/", secure: cookie.secure, expires });
}

/**
 * « Entrer en tant que… » de l'instance de démo (`@/lib/demo-mode`) : remplace la session de
 * l'appareil par une session ordinaire du compte `email`, seulement s'il est un compte de démo
 * (domaine `demo.invalid`, revérifié sur la ligne en base) et jamais un Super Admin.
 * Renvoie `false` sans rien écrire sinon.
 */
export async function openDemoSession(
  request: Request,
  response: NextResponse,
  email: string,
  maxAgeMs: number,
  isDemoEmail: (email: string | null | undefined) => boolean,
): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !isDemoEmail(user.email) || user.isSuperAdmin) return false;
  const cookie = sessionCookieFor(request);
  if (cookie.current) await prisma.session.deleteMany({ where: { sessionToken: cookie.current } });
  const sessionToken = randomUUID();
  const expires = new Date(Date.now() + maxAgeMs);
  await prisma.session.create({ data: { sessionToken, userId: user.id, expires } });
  response.cookies.set(cookie.name, sessionToken, { httpOnly: true, sameSite: "lax", path: "/", secure: cookie.secure, expires });
  return true;
}
