import { NextResponse } from "next/server";
import { DEMO_SESSION_MS, isDemoAccountEmail, isDemoLoginEnabled } from "@/lib/demo-mode";
import { returnToOperator, switchToDemoProfile } from "@/lib/demo-session";
import { DEMO_PROFILE_KEYS, DEMO_USERS } from "../../../../../prisma/fixtures/demo";

/** Redirection relative : l'instance tourne derrière Traefik, `request.url` porte l'hôte local. */
function redirectHome() {
  return new NextResponse(null, { status: 302, headers: { Location: "/" } });
}

function forbidden() {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

/**
 * « Voir en tant que… » (instance de démo) : un opérateur de démo connecté (Super Admin, ou désigné par un Super Admin) ouvre un compte fictif
 * de la démo (`profile`), ou revient à son compte (`action=return`). Gardes : `@/lib/demo-mode`
 * et `@/lib/demo-session`.
 */
export async function POST(request: Request) {
  if (!isDemoLoginEnabled(process.env)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const formData = await request.formData();
  const response = redirectHome();

  if (formData.get("action") === "return") {
    return (await returnToOperator(request, response)) ? response : forbidden();
  }

  const profile = formData.get("profile");
  const def =
    typeof profile === "string" && (DEMO_PROFILE_KEYS as readonly string[]).includes(profile)
      ? DEMO_USERS.find((u) => u.key === profile)
      : undefined;
  if (!def || !isDemoAccountEmail(def.email)) return forbidden();

  return (await switchToDemoProfile(request, response, def.email, DEMO_SESSION_MS)) ? response : forbidden();
}
