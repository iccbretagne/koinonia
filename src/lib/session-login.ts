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
import { prisma } from "./prisma";

const PLAIN = "authjs.session-token";
const SECURE = "__Secure-authjs.session-token";

const cookieValue = (header: string, name: string) => {
  const m = new RegExp(`(?:^|;\\s*)${name.replace(/[.]/g, "\\.")}=([^;]+)`).exec(header);
  return m ? decodeURIComponent(m[1]) : null;
};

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
 * Remplace la session de l'appareil par une session de `userId` : la session en cours (celle du
 * vendeur précédent) est supprimée en base, une nouvelle est créée et son cookie posé.
 */
export async function replaceSession(request: Request, response: NextResponse, userId: string, maxAgeMs: number) {
  const cookie = sessionCookieFor(request);
  if (cookie.current) await prisma.session.deleteMany({ where: { sessionToken: cookie.current } });
  const sessionToken = randomUUID();
  const expires = new Date(Date.now() + maxAgeMs);
  await prisma.session.create({ data: { sessionToken, userId, expires } });
  response.cookies.set(cookie.name, sessionToken, { httpOnly: true, sameSite: "lax", path: "/", secure: cookie.secure, expires });
}
