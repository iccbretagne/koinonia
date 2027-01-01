import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DEMO_SESSION_MS, isDemoAccountEmail, isDemoLoginEnabled } from "@/lib/demo-mode";
import { sessionCookieFor } from "@/lib/session-login";
import { DEMO_PROFILE_KEYS, DEMO_USERS } from "../../../../../prisma/fixtures/demo";

/** Redirection relative : l'instance tourne derrière Traefik, `request.url` porte l'hôte local. */
function backToLogin() {
  return new NextResponse(null, { status: 302, headers: { Location: "/" } });
}

/**
 * « Entrer en tant que… » : ouvre une session pour un compte fictif de la démo, sans Google.
 * Gardes : voir `@/lib/demo-mode`. Comme la connexion de développement, une ligne `Session` et
 * son cookie suffisent (stratégie « database » d'Auth.js) ; la session en cours de l'appareil,
 * celle du profil précédent, est supprimée.
 */
export async function POST(request: Request) {
  if (!isDemoLoginEnabled(process.env)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const formData = await request.formData();
  const profile = formData.get("profile");
  const def =
    typeof profile === "string" && (DEMO_PROFILE_KEYS as readonly string[]).includes(profile)
      ? DEMO_USERS.find((u) => u.key === profile)
      : undefined;
  if (!def || !isDemoAccountEmail(def.email)) return backToLogin();

  const user = await prisma.user.findUnique({ where: { email: def.email } });
  // Revérifié sur la ligne en base : jamais un compte hors démo, jamais un Super Admin.
  if (!user || !isDemoAccountEmail(user.email) || user.isSuperAdmin) return backToLogin();

  const cookie = sessionCookieFor(request);
  if (cookie.current) await prisma.session.deleteMany({ where: { sessionToken: cookie.current } });
  const sessionToken = randomUUID();
  const expires = new Date(Date.now() + DEMO_SESSION_MS);
  await prisma.session.create({ data: { sessionToken, userId: user.id, expires } });

  const response = backToLogin();
  response.cookies.set(cookie.name, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: cookie.secure,
    expires,
  });
  return response;
}
