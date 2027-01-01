import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { isDemoLoginEnabled } from "@/lib/demo-mode";
import { DEMO_ORIGIN_COOKIE, demoSwitchState } from "@/lib/demo-session";
import { PageHeader, buttonClasses } from "@/components/ui";
import { DEMO_PROFILE_KEYS, DEMO_PROFILE_LABELS, DEMO_USERS } from "../../../../../prisma/fixtures/demo";

/**
 * « Voir en tant que… » (instance de démo, docs/demo.md) : une personne qui a l'accès démo choisit
 * un profil fictif. Hors démo, ou sans accès démo : 404, l'écran n'existe pas.
 */
export default async function DemoProfilesPage() {
  if (!isDemoLoginEnabled(process.env)) notFound();
  const session = await requireAuth();
  const state = await demoSwitchState({
    email: session.user.email,
    originToken: (await cookies()).get(DEMO_ORIGIN_COOKIE)?.value,
  });
  if (!state.canSwitch) notFound();

  const profiles = DEMO_PROFILE_KEYS.map((key) => ({
    key,
    name: DEMO_USERS.find((u) => u.key === key)!.name.replace(/^Pasteur /, ""),
    label: DEMO_PROFILE_LABELS[key],
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Démo"
        title="Voir en tant que…"
        description="Personnes et données fictives. Votre compte reste ouvert de côté : « Revenir à mon compte » dans le bandeau ou le menu du compte."
      />
      <ul className="grid max-w-xl gap-2">
        {profiles.map((p) => (
          <li key={p.key}>
            <form action="/api/auth/demo-login" method="POST">
              <input type="hidden" name="profile" value={p.key} />
              <button type="submit" className={`${buttonClasses("secondary")} w-full justify-between text-left`}>
                <span>{p.name}</span>
                <span className="text-right text-sm text-ink-muted">{p.label}</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
