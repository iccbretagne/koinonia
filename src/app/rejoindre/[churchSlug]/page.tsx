import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { registry } from "@/lib/registry";
import { getTurnstileSiteKey } from "@/lib/turnstile";
import PublicFormUnavailable from "@/components/PublicFormUnavailable";
import { buttonClasses } from "@/components/ui/button-classes";
import { getPublicIntakeSettings } from "@/modules/integration";
import JoinForm from "./JoinForm";

/** Valeurs de `?intention=` (liens du portail) ; toute autre valeur est ignorée. */
const INTENTION_PARAMS = { discover: "DISCOVER", accompany: "ACCOMPANY", family: "JOIN_FAMILY" } as const;

export default async function RejoindrePublicPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ churchSlug: string }>;
  readonly searchParams: Promise<{ intention?: string | string[] }>;
}) {
  const { churchSlug } = await params;
  const { intention } = await searchParams;
  const intentionParam = typeof intention === "string" ? intention.toLowerCase() : "";
  const initialIntention =
    intentionParam in INTENTION_PARAMS ? INTENTION_PARAMS[intentionParam as keyof typeof INTENTION_PARAMS] : null;

  const church = await prisma.church.findUnique({
    where: { slug: churchSlug },
    select: { id: true, name: true, slug: true, secretariatEmails: true },
  });

  if (!church) return notFound();

  // Rendu dynamique : la clé Turnstile est lue dans l'environnement du serveur, pas au build.
  await connection();
  const turnstileSiteKey = getTurnstileSiteKey();
  const { privacyNotice, intentionChoiceEnabled } = await getPublicIntakeSettings(church);

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="bg-brand px-4 py-6">
        <div className="max-w-xl mx-auto">
          <p className="text-xs font-semibold text-on-brand/60 uppercase tracking-widest mb-1">
            {church.name}
          </p>
          <h1 className="font-display text-[22px] font-bold leading-7 text-on-brand">
            {intentionChoiceEnabled ? "Prendre contact" : "Rejoindre une famille"}
          </h1>
          <p className="text-sm text-on-brand/70 mt-1">
            {intentionChoiceEnabled
              ? "Remplis ce formulaire : l'équipe d'accueil te recontactera."
              : "Remplis ce formulaire pour rejoindre une famille près de chez toi."}
          </p>
        </div>
      </header>

      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-8">
        {turnstileSiteKey ? (
          <JoinForm
            churchId={church.id}
            churchName={church.name}
            showPastoralCare={registry.has("care")}
            turnstileSiteKey={turnstileSiteKey}
            privacyNotice={privacyNotice}
            intentionChoiceEnabled={intentionChoiceEnabled}
            initialIntention={initialIntention}
          />
        ) : (
          <PublicFormUnavailable churchName={church.name} />
        )}
      </main>

      <footer className="text-center text-xs text-ink-subtle py-5 border-t border-line">
        <p>
          Pas sûr de quelle famille tu fais partie ?{" "}
          <a
            href={`${process.env.NEXT_PUBLIC_FAMILIES_URL ?? "https://familles.iccrennes.fr"}`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses("ghost", "sm")}
          >
            Trouver ta famille
          </a>
        </p>
        <p className="mt-2 text-ink-subtle">Propulsé par <span className="font-medium text-ink-muted">Koinonia</span></p>
      </footer>
    </div>
  );
}
