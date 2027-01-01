import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import Link from "next/link";
import type { Session } from "next-auth";
import { auth, signIn, getCurrentChurchId, isDevLoginEnabled } from "@/lib/auth";
import { isAuthCookieName } from "@/lib/auth-cookies";
import Select from "@/components/ui/Select";
import Button from "@/components/ui/Button";
import { buttonClasses } from "@/components/ui/button-classes";
import { DEV_USERS } from "../../prisma/fixtures/dev-users";
import { DEMO_PROFILE_KEYS, DEMO_PROFILE_LABELS, DEMO_USERS } from "../../prisma/fixtures/demo";
import { isDemoLoginEnabled } from "@/lib/demo-mode";
import { paths } from "@/lib/paths";

// Spec 055 : la page « Aujourd'hui » (/accueil) est l'accueil commun à tous les rôles d'une
// église — elle n'affiche que les blocs que le rôle voit déjà ailleurs, sous les mêmes gardes.
// Sans rôle dans l'église courante (profil pastoral seul, compte en attente), /profile reste
// la destination, comme avant.
async function defaultLandingPage(session: Session) {
  const churchId = await getCurrentChurchId(session);
  const hasChurchRole = session.user.churchRoles.some((r) => r.churchId === churchId);
  return hasChurchRole ? paths.accueil() : paths.profile();
}

/**
 * Retour après connexion : seulement l'écran d'autorisation d'un assistant IA (spec 081), en
 * adresse relative — jamais une adresse arbitraire (redirection ouverte).
 */
function safeNext(next: string | string[] | undefined): string | null {
  if (typeof next !== "string") return null;
  return next.startsWith(`${paths.mcp.autoriser()}?`) && !next.includes("//") && !next.includes("\\") ? next : null;
}

export default async function LoginPage({
  searchParams,
}: {
  readonly searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth();
  const next = safeNext((await searchParams)?.next);

  if (session?.user) {
    redirect(next ?? (await defaultLandingPage(session)));
  }

  // Pas de session, mais des cookies Auth.js quand même présents : session
  // expirée/disparue en base, ou cookies de contrôle OAuth laissés par un
  // callback en échec. Dans les deux cas ils bloquent la reconnexion et rien
  // ne les supprime — on renvoie vers la route de réinitialisation, qui les
  // efface et ramène ici avec un navigateur propre (issue #505). Pas de
  // boucle possible : au retour, il n'y a plus de cookie à nettoyer.
  // Un Server Component ne peut pas écrire de cookie, d'où la redirection.
  const hasStaleAuthCookies = (await cookies())
    .getAll()
    .some((c) => isAuthCookieName(c.name));
  if (hasStaleAuthCookies) {
    redirect("/api/auth/reset");
  }

  const devLoginEnabled = isDevLoginEnabled(process.env);
  const demoLoginEnabled = isDemoLoginEnabled(process.env);
  const demoProfiles = DEMO_PROFILE_KEYS.map((key) => ({
    key,
    name: DEMO_USERS.find((u) => u.key === key)!.name.replace(/^Pasteur /, ""),
    label: DEMO_PROFILE_LABELS[key],
  }));

  return (
    <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-brand-soft via-bg to-accent-soft p-4">
      <div className="w-full max-w-md p-8 bg-surface/90 backdrop-blur rounded-card shadow-float border border-line">
        <div className="flex flex-col items-center">
          {/* Marque des plumes (commune à toutes les églises ICC) plutôt que le logo complet
              d'une église précise : cette page de connexion est partagée par toutes les
              instances multi-églises, l'église n'est pas encore connue à ce stade. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique, pas d'optimisation utile */}
          <img src="/brand/icc-plumes.svg" alt="" width={48} height={48} className="h-12 w-auto mb-4" />
          <h1 className="mb-2 text-center font-display text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-ink">
            Koinonia
          </h1>
        </div>
        <p className="mb-8 text-center text-ink-muted">
          Le back-office opérationnel de votre église, en une seule application.
        </p>
        {demoLoginEnabled && (
          <div className="mb-6">
            <h2 className="mb-1 text-center font-semibold text-ink">Entrer en tant que…</h2>
            <p className="mb-4 text-center text-sm text-ink-muted">
              Démonstration : personnes et données fictives.
            </p>
            <ul className="grid gap-2">
              {demoProfiles.map((u) => (
                <li key={u.key}>
                  <form action="/api/auth/demo-login" method="POST">
                    <input type="hidden" name="profile" value={u.key} />
                    <button type="submit" className={`${buttonClasses("secondary")} w-full justify-between text-left`}>
                      <span>{u.name}</span>
                      <span className="text-sm text-ink-muted text-right">{u.label}</span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        )}
        <form
          action={async () => {
            "use server";
            // redirectTo pointe vers "/" (pas "/dashboard") : au moment de l'appel, la
            // session n'existe pas encore, donc le rôle est inconnu ici. "/" recalculera
            // la destination via defaultLandingPage() une fois la session posée.
            await signIn("google", { redirectTo: next ?? "/" });
          }}
        >
          <button
            type="submit"
            className={`${buttonClasses("secondary")} w-full gap-3`}
          >
            <svg aria-hidden="true" className="w-5 h-5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Se connecter avec Google
          </button>
        </form>

        {/* Échappatoire manuelle (issue #505) : couvre les cas où des cookies
            Auth.js cassés subsistent malgré le nettoyage automatique. Un clic
            remplace la purge des données du site dans le navigateur. */}
        <p className="mt-2 text-center">
          {/* Action discrète (ghost) à 44 px de haut sur mobile : cible tactile confortable. */}
          <Link
            href="/api/auth/reset"
            prefetch={false}
            className={buttonClasses("ghost", "sm")}
          >
            Problème de connexion ?
          </Link>
        </p>

        {devLoginEnabled && (
          <div className="pt-6 mt-6 border-t border-dashed border-control-line">
            <p className="mb-3 text-xs text-center text-ink-subtle">
              Développement uniquement
            </p>
            <form action="/api/auth/dev-login" method="POST" className="space-y-3">
              <Select
                label="Compte de test"
                name="devUserKey"
                placeholder="Choisir un compte de test…"
                options={DEV_USERS.map((u) => ({
                  value: u.key,
                  label: `${u.displayName} (${u.role ?? "profil pastoral"})`,
                }))}
              />
              <Button type="submit" variant="secondary" className="w-full">
                Se connecter avec ce compte
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
