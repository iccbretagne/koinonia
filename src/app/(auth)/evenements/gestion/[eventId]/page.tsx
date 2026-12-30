import { requireAuth, requireChurchPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { PageHeader, buttonClasses } from "@/components/ui";
import { getOrCreatePrimaryShareToken, buildPublicAudioUrl } from "@/modules/audio";
import EventDetailClient from "./EventDetailClient";
import EventFormsBlock from "@/components/forms/EventFormsBlock";
import { registry } from "@/lib/registry";
import { paths } from "@/lib/paths";
import { isOpenFlag } from "@/lib/opening-params";

export default async function EventDetailPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ eventId: string }>;
  readonly searchParams: Promise<{ serie?: string }>;
}) {
  const session = await requireAuth();
  const { eventId } = await params;

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      church: { select: { id: true, name: true } },
      eventDepts: {
        include: { department: { select: { id: true, name: true } } },
      },
    },
  });

  if (!event) notFound();

  await requireChurchPermission("events:manage", event.churchId);

  const allDepartments = await prisma.department.findMany({
    where: { ministry: { churchId: event.churchId } },
    include: { ministry: { select: { id: true, name: true } } },
    orderBy: [{ ministry: { name: "asc" } }, { name: "asc" }],
  });

  // Formulaires de participation rattachés (spec 079, lot 3).
  const forms = registry.has("forms") ? await (await import("@/modules/forms")).listFormsForEvent({ eventId: event.id }) : [];
  const formsManager = forms.length > 0 && (await (await import("@/lib/auth")).hasChurchPermission(session, "forms:manage", event.churchId));

  const linkedDeptIds = new Set(event.eventDepts.map((ed) => ed.departmentId));

  // « Série » (`?serie=1`) : la fiche s'ouvre comme réglage de la série, à partir de cette date
  // — la première date de la série comprise (elle porte `isRecurrenceParent`).
  const seriesParentId = event.isRecurrenceParent ? event.id : event.seriesId;
  const seriesDates =
    seriesParentId && isOpenFlag((await searchParams).serie)
      ? await prisma.event.findMany({
          where: { OR: [{ id: seriesParentId }, { seriesId: seriesParentId }], date: { gte: event.date } },
          select: { date: true },
          orderBy: { date: "asc" },
        })
      : null;
  const seriesSummary = seriesDates && seriesDates.length > 0
    ? { count: seriesDates.length, from: seriesDates[0].date.toISOString(), to: seriesDates.at(-1)!.date.toISOString() }
    : null;

  // Signalement d'un enregistrement audio rattaché (spec 020) — events:manage (Super Admin,
  // Admin, Secrétaire) est un sous-ensemble strict des rôles ayant audio:view : aucun contrôle
  // d'accès audio supplémentaire n'est nécessaire pour quiconque atteint déjà cette page.
  const audioService = await prisma.audioService.findUnique({
    where: { planningEventId: event.id },
    include: { segments: { include: { rendition: true } } },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={event.title}
        description={`${event.type} — ${new Date(event.date).toLocaleDateString("fr-FR", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        })} — ${event.church.name}`}
      />

      {audioService && (
        <section className="flex flex-col items-start gap-2">
          <h2 className="font-display text-[17px] font-semibold leading-6 text-ink">Enregistrement audio</h2>
          {audioService.status === "PUBLISHED" ? (
            <a
              href={buildPublicAudioUrl(
                (await getOrCreatePrimaryShareToken(audioService.id, event.churchId)).token
              )}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses("secondary", "md")}
            >
              Écouter l&apos;enregistrement
              <ExternalLink aria-hidden="true" className="size-4" strokeWidth={1.75} />
            </a>
          ) : (
            <>
              <p className="text-[15px] leading-[22px] text-ink-muted">
                En préparation — {audioService.segments.filter((s) => s.rendition).length}/
                {audioService.segments.length} séquence
                {audioService.segments.length > 1 ? "s" : ""} prête
                {audioService.segments.length > 1 ? "s" : ""}
              </p>
              <Link href={paths.audio.productionService(audioService.id)} className={buttonClasses("secondary", "md")}>
                Suivre la production
              </Link>
            </>
          )}
        </section>
      )}

      <EventFormsBlock forms={forms} manage={formsManager} />

      <EventDetailClient
        eventId={event.id}
        isRecurring={event.isRecurrenceParent || !!event.seriesId}
        seriesSummary={seriesSummary}
        allowAnnouncements={event.allowAnnouncements}
        trackedForDiscipleship={event.trackedForDiscipleship}
        reportEnabled={event.reportEnabled}
        statsEnabled={event.statsEnabled}
        welcomeDutyEnabled={event.welcomeDutyEnabled}
        departments={allDepartments.map((d) => ({
          id: d.id,
          name: d.name,
          ministryName: d.ministry.name,
          linked: linkedDeptIds.has(d.id),
        }))}
      />
    </div>
  );
}
