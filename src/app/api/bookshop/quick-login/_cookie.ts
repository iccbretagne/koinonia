/**
 * Cookies de la connexion rapide à la caisse (ADR-0037).
 * - `koinonia-quick-login` : `<id>.<secret>` du code affiché, réservé aux routes qui le lisent,
 *   illisible par le navigateur, 2 minutes.
 * - `koinonia-till` : `<id>.<clé>` du poste de caisse enregistré, longue durée, lu par le lien de
 *   démarrage `/caisse` et ses routes publiques.
 */
import type { NextResponse } from "next/server";
import { QUICK_LOGIN_TTL_MS } from "@/modules/bookshop";
import { sessionCookieFor } from "@/lib/session-login";

export const QUICK_LOGIN_COOKIE = "koinonia-quick-login";
export const TILL_COOKIE = "koinonia-till";
/** Durée maximale qu'acceptent les navigateurs (400 jours). */
const TILL_MAX_AGE_S = 400 * 86_400;

const read = (header: string | null, name: string): { id: string; secret: string } | null => {
  const m = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(header ?? "");
  if (!m) return null;
  const [id, secret] = decodeURIComponent(m[1]).split(".");
  return id && secret ? { id, secret } : null;
};

export function setQuickLoginCookie(request: Request, response: NextResponse, id: string, secret: string) {
  response.cookies.set(QUICK_LOGIN_COOKIE, `${id}.${secret}`, {
    httpOnly: true,
    sameSite: "strict",
    path: "/api/bookshop",
    secure: sessionCookieFor(request).secure,
    maxAge: Math.floor(QUICK_LOGIN_TTL_MS / 1000),
  });
}

export function clearQuickLoginCookie(response: NextResponse) {
  response.cookies.set(QUICK_LOGIN_COOKIE, "", { httpOnly: true, sameSite: "strict", path: "/api/bookshop", maxAge: 0 });
}

/** `{ id, secret }` du code affiché, ou null. */
export const readQuickLoginCookie = (request: Request) => read(request.headers.get("cookie"), QUICK_LOGIN_COOKIE);

export function setTillCookie(request: Request, response: NextResponse, id: string, key: string) {
  response.cookies.set(TILL_COOKIE, `${id}.${key}`, { httpOnly: true, sameSite: "lax", path: "/", secure: sessionCookieFor(request).secure, maxAge: TILL_MAX_AGE_S });
}

export function clearTillCookie(response: NextResponse) {
  response.cookies.set(TILL_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

/** `{ id, secret }` du poste enregistré (en-tête `cookie` d'une requête ou d'une page), ou null. */
export const readTillCookie = (cookieHeader: string | null) => read(cookieHeader, TILL_COOKIE);
