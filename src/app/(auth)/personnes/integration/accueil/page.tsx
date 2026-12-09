import { notFound } from "next/navigation";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { qrPath } from "@/lib/qr";
import { getWelcomeAccess, integrationCounts, pickWelcomeEvent, todayForms, welcomeEvents } from "@/modules/integration";
import WelcomeBoard from "./WelcomeBoard";

function appUrl() {
  return process.env.APP_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL || "http://localhost:3000";
}

/**
 * Accueil du dimanche (spec 100) : le téléphone du conseiller d'intégration pendant l'accueil —
 * comptage du compte rendu, liens rapides (formulaire, nouveau converti), formulaires du jour.
 */
export default async function WelcomePage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  const access = await getWelcomeAccess(session, churchId);
  if (!access.manage && !access.integration && !access.msdp) notFound();

  const now = new Date();
  const [church, events, forms] = await Promise.all([
    prisma.church.findUnique({ where: { id: churchId }, select: { slug: true } }),
    welcomeEvents(churchId, now),
    todayForms(churchId, now),
  ]);
  const selected = pickWelcomeEvent(events, now);
  const counts = selected ? await integrationCounts(selected.id) : null;
  const formUrl = church?.slug ? `${appUrl()}/rejoindre/${church.slug}` : null;

  return (
    <WelcomeBoard
      churchId={churchId}
      initial={{
        events: events.map((e) => ({ id: e.id, title: e.title, date: e.date.toISOString() })),
        eventId: selected?.id ?? null,
        counts,
        canCount: access.manage || access.integration,
        forms: forms.map((f) => ({ ...f, at: f.at.toISOString() })),
      }}
      formUrl={formUrl}
      formQr={formUrl ? qrPath(formUrl) : null}
      canConvert={access.manage || access.msdp}
    />
  );
}
