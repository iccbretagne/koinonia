/**
 * Cookie de l'ordinateur de la caisse pour la connexion rapide (ADR-0037) : `<id>.<secret>`,
 * réservé aux routes de la connexion rapide, illisible par le navigateur, 2 minutes.
 */
import type { NextResponse } from "next/server";
import { QUICK_LOGIN_TTL_MS } from "@/modules/bookshop";
import { sessionCookieFor } from "@/lib/session-login";

export const QUICK_LOGIN_COOKIE = "koinonia-quick-login";
const PATH = "/api/bookshop/quick-login";

export function setQuickLoginCookie(request: Request, response: NextResponse, id: string, secret: string) {
  response.cookies.set(QUICK_LOGIN_COOKIE, `${id}.${secret}`, {
    httpOnly: true,
    sameSite: "strict",
    path: PATH,
    secure: sessionCookieFor(request).secure,
    maxAge: Math.floor(QUICK_LOGIN_TTL_MS / 1000),
  });
}

export function clearQuickLoginCookie(response: NextResponse) {
  response.cookies.set(QUICK_LOGIN_COOKIE, "", { httpOnly: true, sameSite: "strict", path: PATH, maxAge: 0 });
}

/** `{ id, secret }` du cookie, ou null. */
export function readQuickLoginCookie(request: Request): { id: string; secret: string } | null {
  const m = /(?:^|;\s*)koinonia-quick-login=([^;]+)/.exec(request.headers.get("cookie") ?? "");
  if (!m) return null;
  const [id, secret] = decodeURIComponent(m[1]).split(".");
  return id && secret ? { id, secret } : null;
}
