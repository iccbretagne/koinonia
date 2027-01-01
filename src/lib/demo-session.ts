/**
 * « Voir en tant que… » de l'instance de démo (`@/lib/demo-mode`, docs/demo.md).
 *
 * On se connecte d'abord normalement (Google) ; une personne qui a l'**accès démo**
 * (opérateur de démo, `@/lib/demo-operators`) peut alors ouvrir l'un des comptes fictifs, puis revenir à son compte.
 * Sa propre session n'est ni supprimée ni prolongée : son jeton est mis de côté dans un cookie
 * `httpOnly` (`DEMO_ORIGIN_COOKIE`) pendant qu'elle joue un profil. Chaque geste revérifie en base
 * que ce jeton est une session ordinaire, non expirée, d'un compte qui a toujours l'accès démo.
 *
 * Verrous, tous côté serveur : `KOINONIA_DEMO=true` dans le `.env` de l'instance (vérifié par
 * les appelants), accès démo, comptes ouvrables limités au domaine réservé `demo.invalid` et
 * jamais un Super Admin.
 */
import { randomUUID } from "node:crypto";
import type { NextResponse } from "next/server";
import { cookieValue } from "./cookies";
import { isDemoAccountEmail } from "./demo-mode";
import { isDemoOperator } from "./demo-operators";
import { logAudit } from "./audit";
import { prisma } from "./prisma";
import { sessionCookieFor } from "./session-login";

export const DEMO_ORIGIN_COOKIE = "koinonia-demo-origin";

interface OperatorSession {
  token: string;
  expires: Date;
  userId: string;
}

/** Session ordinaire, valide, d'un compte qui a l'accès démo ; sinon `null`. */
export async function operatorSession(token: string | null | undefined): Promise<OperatorSession | null> {
  if (!token) return null;
  const row = await prisma.session.findUnique({
    where: { sessionToken: token },
    select: {
      sessionToken: true,
      expires: true,
      scope: true,
      userId: true,
      user: { select: { email: true, isSuperAdmin: true } },
    },
  });
  if (!row || row.scope !== null || row.expires <= new Date()) return null;
  if (!(await isDemoOperator(row.user))) return null;
  return { token: row.sessionToken, expires: row.expires, userId: row.userId };
}

/** La personne qui pilote la démo depuis cet appareil : elle-même, ou celle mise de côté. */
async function resolveOperator(request: Request) {
  const cookie = sessionCookieFor(request);
  const self = await operatorSession(cookie.current);
  if (self) return { cookie, operator: self, currentIsOperator: true };
  const origin = await operatorSession(cookieValue(request.headers.get("cookie"), DEMO_ORIGIN_COOKIE));
  if (origin) return { cookie, operator: origin, currentIsOperator: false };
  return null;
}

function setOriginCookie(response: NextResponse, secure: boolean, operator: OperatorSession) {
  response.cookies.set(DEMO_ORIGIN_COOKIE, operator.token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    expires: operator.expires,
  });
}

/**
 * Ouvre le compte de démo `email` sur cet appareil. `false` sans rien écrire si l'appareil n'est
 * pas piloté par une personne qui a l'accès démo, ou si le compte n'est pas un compte de démo.
 */
export async function switchToDemoProfile(
  request: Request,
  response: NextResponse,
  email: string,
  maxAgeMs: number,
): Promise<boolean> {
  const resolved = await resolveOperator(request);
  if (!resolved) return false;
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, isSuperAdmin: true } });
  if (!user || !isDemoAccountEmail(user.email) || user.isSuperAdmin) return false;

  const { cookie, operator, currentIsOperator } = resolved;
  // Le profil joué jusqu'ici est fermé ; la session de la personne, elle, est gardée de côté.
  if (!currentIsOperator && cookie.current) {
    await prisma.session.deleteMany({ where: { sessionToken: cookie.current } });
  }
  const sessionToken = randomUUID();
  const expires = new Date(Math.min(Date.now() + maxAgeMs, operator.expires.getTime()));
  await prisma.session.create({ data: { sessionToken, userId: user.id, expires } });
  response.cookies.set(cookie.name, sessionToken, { httpOnly: true, sameSite: "lax", path: "/", secure: cookie.secure, expires });
  setOriginCookie(response, cookie.secure, operator);
  await logAudit({
    userId: operator.userId,
    action: "CREATE",
    entityType: "DemoProfileSwitch",
    entityId: user.id,
    details: { profile: user.email },
  });
  return true;
}

/** « Revenir à mon compte » : ferme le profil de démo et rend sa session à la personne. */
export async function returnToOperator(request: Request, response: NextResponse): Promise<boolean> {
  const resolved = await resolveOperator(request);
  if (!resolved || resolved.currentIsOperator) return false;
  const { cookie, operator } = resolved;
  if (cookie.current) await prisma.session.deleteMany({ where: { sessionToken: cookie.current } });
  response.cookies.set(cookie.name, operator.token, { httpOnly: true, sameSite: "lax", path: "/", secure: cookie.secure, expires: operator.expires });
  response.cookies.set(DEMO_ORIGIN_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", secure: cookie.secure, maxAge: 0 });
  return true;
}

/**
 * À la déconnexion : la session mise de côté est fermée aussi. Sans cela, quelqu'un qui reprend
 * l'appareil après « Se déconnecter » pourrait revenir au compte mis de côté.
 */
export async function closeOperatorSession(originToken: string | null | undefined): Promise<void> {
  if (originToken) await prisma.session.deleteMany({ where: { sessionToken: originToken } });
}

/**
 * Ce que le menu du compte propose : « Voir en tant que… » à la personne qui a l'accès démo et
 * au profil qu'elle joue ; « Revenir à mon compte » seulement pendant qu'elle joue un profil.
 */
export async function demoSwitchState(input: {
  email: string | null | undefined;
  isSuperAdmin: boolean;
  originToken: string | null | undefined;
}): Promise<{ canSwitch: boolean; impersonating: boolean }> {
  if (await isDemoOperator(input)) return { canSwitch: true, impersonating: false };
  if (!isDemoAccountEmail(input.email) || !(await operatorSession(input.originToken))) {
    return { canSwitch: false, impersonating: false };
  }
  return { canSwitch: true, impersonating: true };
}

/**
 * Un compte de démo n'a de session que par « Voir en tant que… ». Si la personne qui l'a ouvert
 * n'est plus opérateur (retirée, date de fin passée) ou s'est déconnectée, la session du profil est
 * fermée au prochain écran.
 */
export async function closeOrphanDemoSession(sessionToken: string | null | undefined): Promise<void> {
  if (sessionToken) await prisma.session.deleteMany({ where: { sessionToken } });
}
