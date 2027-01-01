import { NextResponse } from "next/server";
import { DEMO_SESSION_MS, isDemoAccountEmail, isDemoLoginEnabled } from "@/lib/demo-mode";
import { openDemoSession } from "@/lib/session-login";
import { DEMO_PROFILE_KEYS, DEMO_USERS } from "../../../../../prisma/fixtures/demo";

/** Redirection relative : l'instance tourne derrière Traefik, `request.url` porte l'hôte local. */
function backToLogin() {
  return new NextResponse(null, { status: 302, headers: { Location: "/" } });
}

/**
 * « Entrer en tant que… » : ouvre une session pour un compte fictif de la démo, sans Google.
 * Gardes : voir `@/lib/demo-mode`. Comme la connexion de développement, une ligne `Session` et
 * son cookie suffisent (stratégie « database » d'Auth.js) ; la session en cours de l'appareil,
 * celle du profil précédent, est supprimée (`openDemoSession`).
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

  const response = backToLogin();
  // Jamais un compte hors démo, jamais un Super Admin : revérifié sur la ligne en base.
  const opened = await openDemoSession(request, response, def.email, DEMO_SESSION_MS, isDemoAccountEmail);
  return opened ? response : backToLogin();
}
