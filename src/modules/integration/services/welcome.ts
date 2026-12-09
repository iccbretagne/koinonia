import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { parisDateTime, parisParts } from "@/lib/paris-time";
import { REPORT_STAT_FIELDS, reportSectionType } from "@/lib/report-stats";
import { Prisma } from "@/generated/prisma/client";
import type { WelcomeCountKey } from "../schemas";

/**
 * Accueil du dimanche (spec 100) : le conseiller d'intégration compte, depuis son téléphone, les
 * rubriques de la section Intégration du compte rendu de l'événement du jour. C'est **la même
 * donnée** que le compte rendu (aucune copie) ; le comptage reste manuel et fait référence.
 */

export interface WelcomeEvent {
  id: string;
  title: string;
  date: Date;
}

/** Bornes du jour de Paris qui contient `now` (changement d'heure compris). */
export function parisDayBounds(now: Date): { start: Date; end: Date; day: string } {
  const day = parisParts(now).day;
  const [y, m, d] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return { start: parisDateTime(day, "00:00"), end: parisDateTime(next, "00:00"), day };
}

/** Événements du jour (heure de Paris) de l'église pour lesquels un compte rendu est attendu. */
export async function welcomeEvents(churchId: string, now: Date = new Date()): Promise<WelcomeEvent[]> {
  const { start, end } = parisDayBounds(now);
  return prisma.event.findMany({
    where: { churchId, reportEnabled: true, date: { gte: start, lt: end } },
    select: { id: true, title: true, date: true },
    orderBy: { date: "asc" },
  });
}

/**
 * Événement auquel rattacher un formulaire envoyé maintenant : le dernier commencé du jour,
 * à défaut le premier à venir ; aucun s'il n'y a pas d'événement à compte rendu attendu.
 */
export function pickWelcomeEvent(events: WelcomeEvent[], now: Date): WelcomeEvent | null {
  if (events.length === 0) return null;
  const started = events.filter((e) => e.date.getTime() <= now.getTime());
  return started.at(-1) ?? events[0];
}

/** Église d'un événement (celle qui fait foi), ou `null`. */
export async function eventChurchId(eventId: string): Promise<string | null> {
  return (await prisma.event.findUnique({ where: { id: eventId }, select: { churchId: true } }))?.churchId ?? null;
}

/** Valeurs actuelles de la section Intégration du compte rendu (`null` = non saisie). */
export async function integrationCounts(eventId: string): Promise<Record<WelcomeCountKey, number | null>> {
  const sections = await prisma.eventReportSection.findMany({
    where: { report: { eventId } },
    select: { label: true, stats: true },
  });
  const section = sections.find((s) => reportSectionType(s.label) === "integration");
  const stats = (section?.stats ?? {}) as Record<string, number | null>;
  const counts = {} as Record<WelcomeCountKey, number | null>;
  for (const field of REPORT_STAT_FIELDS.integration) {
    counts[field.key as WelcomeCountKey] = typeof stats[field.key] === "number" ? stats[field.key] : null;
  }
  return counts;
}

/**
 * Écrit une rubrique de la section Intégration du compte rendu (créé au besoin), **clé par clé**
 * et sous verrou de la ligne du compte rendu : deux téléphones qui comptent en même temps ne
 * s'écrasent pas. La section prend le nom du département Intégration de l'église, à défaut
 * « Intégration ». Journalisé.
 */
export async function setIntegrationCount(params: {
  eventId: string;
  churchId: string;
  key: WelcomeCountKey;
  value: number | null;
  userId: string;
}): Promise<Record<WelcomeCountKey, number | null>> {
  const { eventId, churchId, key, value, userId } = params;
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, churchId: true, reportEnabled: true } });
  if (!event || event.churchId !== churchId) throw new ApiError(404, "Événement introuvable");
  if (!event.reportEnabled) throw new ApiError(400, "Aucun compte rendu n'est attendu pour cet événement");

  // Compte rendu créé hors transaction : deux téléphones qui comptent la première rubrique au
  // même instant se heurtent à l'unicité `eventId` ; le perdant relit simplement la ligne créée.
  const existing = await prisma.eventReport.findUnique({ where: { eventId }, select: { id: true } });
  if (!existing) {
    await prisma.eventReport
      .create({ data: { eventId, churchId, authorId: userId }, select: { id: true } })
      .catch((error: unknown) => {
        if ((error as { code?: string }).code !== "P2002") throw error;
      });
  }

  await prisma.$transaction(async (tx) => {
    const report = await tx.eventReport.findUniqueOrThrow({ where: { eventId }, select: { id: true } });
    // Verrou de la ligne du compte rendu : sérialise les saisies concurrentes de ses sections.
    await tx.$queryRaw`SELECT id FROM event_reports WHERE id = ${report.id} FOR UPDATE`;
    const sections = await tx.eventReportSection.findMany({
      where: { reportId: report.id },
      select: { id: true, label: true, stats: true, position: true },
    });
    const section = sections.find((s) => reportSectionType(s.label) === "integration");
    if (section) {
      const stats = { ...((section.stats ?? {}) as Record<string, number | null>), [key]: value };
      await tx.eventReportSection.update({ where: { id: section.id }, data: { stats: stats as Prisma.InputJsonValue } });
    } else {
      const dept = await tx.department.findFirst({
        where: { function: "INTEGRATION", ministry: { churchId } },
        select: { id: true, name: true },
        orderBy: { id: "asc" },
      });
      const label = dept && reportSectionType(dept.name) === "integration" ? dept.name : "Intégration";
      await tx.eventReportSection.create({
        data: {
          reportId: report.id,
          departmentId: dept?.id ?? null,
          label,
          position: sections.reduce((max, s) => Math.max(max, s.position + 1), 0),
          stats: { [key]: value } as Prisma.InputJsonValue,
        },
      });
    }
  });

  await logAudit({ userId, churchId, action: "UPDATE", entityType: "EventReport", entityId: eventId, details: { welcomeCount: { [key]: value } } });
  return integrationCounts(eventId);
}

export interface TodayFormRow {
  kind: "request" | "draft";
  /** Dossier envoyé : identifiant (lien vers la fiche) ; brouillon : jamais de nom. */
  id: string;
  name: string | null;
  newcomer: boolean;
  convert: boolean;
  step: number | null;
  at: Date;
}

/**
 * Formulaires du jour (spec 100) : dossiers envoyés aujourd'hui (rattachés à l'événement ou
 * envoyés dans la journée) et brouillons non envoyés, **anonymes** (étape d'arrêt seulement).
 * Ne contient que les personnes qui ont accepté de remplir le formulaire.
 */
export async function todayForms(churchId: string, now: Date = new Date()): Promise<TodayFormRow[]> {
  const { start, end } = parisDayBounds(now);
  const [requests, drafts] = await Promise.all([
    prisma.familyIntegrationRequest.findMany({
      where: { churchId, archivedAt: null, submittedAt: { gte: start, lt: end } },
      select: { id: true, firstName: true, lastName: true, integrationTrack: true, salvationCall: true, submittedAt: true, msdpFollowUp: { select: { id: true } } },
      orderBy: { submittedAt: "desc" },
    }),
    prisma.integrationFormDraft.findMany({
      where: { churchId, submittedAt: null, createdAt: { gte: start, lt: end } },
      select: { id: true, step: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  return [
    ...requests.map((r) => ({
      kind: "request" as const,
      id: r.id,
      name: `${r.firstName} ${r.lastName}`,
      newcomer: r.integrationTrack,
      convert: r.salvationCall || Boolean(r.msdpFollowUp),
      step: null,
      at: r.submittedAt,
    })),
    ...drafts.map((d) => ({ kind: "draft" as const, id: d.id, name: null, newcomer: false, convert: false, step: d.step, at: d.updatedAt })),
  ];
}
