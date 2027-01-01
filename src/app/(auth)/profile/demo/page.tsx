import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { requireAuth, requireSuperAdmin } from "@/lib/auth";
import { ZodError } from "zod";
import { ApiError } from "@/lib/api-utils";
import { grantDemoOperator, listDemoOperators, revokeDemoOperator } from "@/lib/demo-operators";
import { paths } from "@/lib/paths";
import { isDemoLoginEnabled } from "@/lib/demo-mode";
import { DEMO_ORIGIN_COOKIE, demoSwitchState } from "@/lib/demo-session";
import { Alert, PageHeader, buttonClasses, controlClasses, fieldLabelClasses } from "@/components/ui";
import { DEMO_PROFILE_KEYS, DEMO_PROFILE_LABELS, DEMO_USERS } from "../../../../../prisma/fixtures/demo";

/**
 * « Voir en tant que… » (instance de démo, docs/demo.md) : une personne qui a l'accès démo choisit
 * un profil fictif. Hors démo, ou sans accès démo : 404, l'écran n'existe pas.
 *
 * Un Super Admin (opérateur d'office) y désigne aussi les autres opérateurs. Ces gestes sont des
 * Server Actions de cette page seulement : aucune route d'API en plus, et chacune revérifie le mode
 * démo et le Super Admin (DB) — un profil joué n'est jamais Super Admin.
 */
async function assertDemoSuperAdmin() {
  "use server";
  if (!isDemoLoginEnabled(process.env)) notFound();
  return requireSuperAdmin();
}

async function grantAction(formData: FormData) {
  "use server";
  const session = await assertDemoSuperAdmin();
  let failed = false;
  try {
    await grantDemoOperator({ email: String(formData.get("email") ?? ""), until: String(formData.get("until") ?? "") }, session.user.id);
  } catch (e) {
    if (!(e instanceof ApiError) && !(e instanceof ZodError)) throw e;
    failed = true;
  }
  // Message fixe : rien de ce que contient l'adresse n'est affiché.
  redirect(failed ? `${paths.profile.demo()}?erreur=1` : paths.profile.demo());
}

async function revokeAction(formData: FormData) {
  "use server";
  const session = await assertDemoSuperAdmin();
  await revokeDemoOperator(String(formData.get("id") ?? ""), session.user.id);
  redirect(paths.profile.demo());
}

const dateFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

export default async function DemoProfilesPage({
  searchParams,
}: {
  readonly searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isDemoLoginEnabled(process.env)) notFound();
  const session = await requireAuth();
  const state = await demoSwitchState({
    email: session.user.email,
    isSuperAdmin: session.user.isSuperAdmin,
    originToken: (await cookies()).get(DEMO_ORIGIN_COOKIE)?.value,
  });
  if (!state.canSwitch) notFound();
  const manage = session.user.isSuperAdmin && !state.impersonating;
  const operators = manage ? await listDemoOperators() : [];
  const error = manage && (await searchParams)?.erreur === "1";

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

      {manage && (
        <section aria-labelledby="demo-operators" className="flex max-w-xl flex-col gap-4">
          <div>
            <h2 id="demo-operators" className="font-display text-lg font-semibold text-ink">
              Opérateurs de démo
            </h2>
            <p className="text-sm text-ink-muted">
              Comptes Google qui peuvent « Voir en tant que… » sur cette démo. Les Super Admins le sont
              d&apos;office. Rôle propre à la démo : il n&apos;existe pas ailleurs.
            </p>
          </div>
          {error && (
            <Alert tone="danger">
              Opérateur non ajouté : adresse invalide, compte de démo ou date déjà passée.
            </Alert>
          )}
          {operators.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
              {operators.map((o) => {
                const expired = o.expiresAt !== null && o.expiresAt <= new Date();
                return (
                  <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-2">
                    <span className="min-w-0">
                      <span className="block truncate text-ink">{o.email}</span>
                      <span className="text-sm text-ink-muted">
                        {o.expiresAt === null
                          ? "Sans fin"
                          : expired
                            ? `Terminé le ${dateFr.format(o.expiresAt)}`
                            : `Jusqu'au ${dateFr.format(o.expiresAt)}`}
                      </span>
                    </span>
                    <form action={revokeAction}>
                      <input type="hidden" name="id" value={o.id} />
                      <button type="submit" className={buttonClasses("ghost", "sm")}>
                        Retirer
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
          <form action={grantAction} className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-56 flex-1 flex-col gap-1">
              <span className={fieldLabelClasses}>Compte Google</span>
              <input name="email" type="email" required maxLength={191} className={controlClasses()} />
            </label>
            <label className="flex flex-col gap-1">
              <span className={fieldLabelClasses}>Jusqu&apos;au (facultatif)</span>
              <input name="until" type="date" className={controlClasses()} />
            </label>
            <button type="submit" className={buttonClasses("primary")}>
              Ajouter
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
