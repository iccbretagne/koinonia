import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { getUserDepartmentScope, hasChurchPermission } from "@/lib/auth";
import { registry } from "@/lib/registry";
import { paths } from "@/lib/paths";
import { deadlineText } from "@/lib/ux-v2/due";
import { listLinkedMemberIds, listMemberAvailability, PLANNED_STATUSES } from "@/modules/planning";
import type { OpenAssignment } from "@/modules/campaigns";
import type { TodoQueue } from "./TodoBlock";

/**
 * Données de l'Accueil 2.0 (spec 108). Rien de nouveau pour la personne : chaque lecture reprend le
 * droit et le périmètre de l'écran où elle mène (`planning:department` et `getUserDepartmentScope`
 * pour les équipes, fiche liée pour ses propres réponses).
 */

/** Horizon des plannings annoncés « à faire ». */
const HORIZON_DAYS = 35;
/** Une échéance à moins de trois jours est urgente. */
const SOON_MS = 3 * 24 * 3600_000;
const DAY_MS = 24 * 3600_000;
const TZ = "Europe/Paris";

const shortDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
export interface TeamStatus {
  readonly id: string;
  readonly name: string;
  /** Prochain événement de l'équipe, avec le nombre de personnes placées. */
  readonly next: { readonly eventId: string; readonly title: string; readonly date: Date; readonly placed: number } | null;
  /** Dates à venir sans personne. */
  readonly empty: readonly { readonly eventId: string; readonly title: string; readonly date: Date; readonly deadline: Date | null }[];
}

export interface HomeTask {
  readonly key: string;
  readonly title: string;
  readonly meta?: string;
  readonly href: string;
  readonly urgent: boolean;
  /** Échéance, pour le tri. */
  readonly at?: number;
  readonly count?: number;
}

/**
 * État des équipes que la personne tient. `null` : elle n'en tient aucune **en particulier**
 * (STAR, ou vue de toute l'église, résumée par `churchGaps`).
 */
export async function loadTeams(session: Session, churchId: string, now: Date): Promise<TeamStatus[] | null> {
  if (!registry.has("planning") || !(await hasChurchPermission(session, "planning:department", churchId))) return null;
  const scope = getUserDepartmentScope(session, churchId);
  if (!scope.scoped || scope.departmentIds.length === 0) return null;
  const [departments, rows] = await Promise.all([
    prisma.department.findMany({
      where: { id: { in: scope.departmentIds }, ministry: { churchId } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    upcomingRows(churchId, now, { in: scope.departmentIds }),
  ]);
  return departments.map((d) => teamStatus(d, rows.filter((r) => r.departmentId === d.id)));
}

type Row = Awaited<ReturnType<typeof upcomingRows>>[number];

function upcomingRows(churchId: string, now: Date, departmentId?: { in: string[] }) {
  return prisma.eventDepartment.findMany({
    where: {
      ...(departmentId ? { departmentId } : { department: { isSystem: false } }),
      event: { churchId, date: { gte: now, lte: new Date(now.getTime() + HORIZON_DAYS * DAY_MS) } },
    },
    select: {
      departmentId: true,
      event: { select: { id: true, title: true, date: true, planningDeadline: true } },
      _count: { select: { plannings: { where: { status: { in: [...PLANNED_STATUSES] } } } } },
    },
    orderBy: { event: { date: "asc" } },
  });
}

export function teamStatus(department: { id: string; name: string }, rows: readonly Row[]): TeamStatus {
  const next = rows[0];
  return {
    ...department,
    next: next ? { eventId: next.event.id, title: next.event.title, date: next.event.date, placed: next._count.plannings } : null,
    empty: rows
      .filter((r) => r._count.plannings === 0)
      .map((r) => ({ eventId: r.event.id, title: r.event.title, date: r.event.date, deadline: r.event.planningDeadline })),
  };
}

/** Vue de toute l'église (Admin, Secrétaire) : prochain événement où des équipes n'ont personne. */
export async function loadChurchGap(session: Session, churchId: string, now: Date) {
  if (!registry.has("planning") || !(await hasChurchPermission(session, "planning:department", churchId))) return null;
  if (getUserDepartmentScope(session, churchId).scoped) return null;
  const rows = (await upcomingRows(churchId, now)).filter((r) => r._count.plannings === 0);
  if (rows.length === 0) return null;
  const event = rows[0].event;
  return { eventId: event.id, title: event.title, date: event.date, teams: rows.filter((r) => r.event.id === event.id).length };
}

/** Dates où l'on attend encore la réponse de la personne (mois en cours et suivant). */
export async function loadPendingAnswers(session: Session, churchId: string, now: Date) {
  if (!registry.has("planning") || !(await hasChurchPermission(session, "planning:view", churchId))) return null;
  const memberIds = await listLinkedMemberIds(session.user.id, churchId);
  if (memberIds.length === 0) return null;
  const months = [now, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 12))];
  const lists = await Promise.all(memberIds.flatMap((id) => months.map((m) => listMemberAvailability(id, churchId, m, now))));
  const waiting = lists
    .flatMap((l) => l.events)
    .filter((e) => e.date >= now && e.departments.some((d) => d.state === "NO_RESPONSE"))
    .toSorted((a, b) => a.date.getTime() - b.date.getTime());
  const unique = [...new Map(waiting.map((e) => [e.id, e])).values()];
  return unique.length > 0 ? { count: unique.length, first: unique[0] } : null;
}

const QUEUE_TITLES: Readonly<Record<string, string>> = {
  secretariat: "Traiter les demandes reçues",
  "accounting-validate": "Valider des demandes comptables",
  "accounting-pay": "Remettre de l'argent",
  "accounting-justify": "Examiner des justificatifs",
  care: "Confier des rendez-vous et des suivis",
  ticketing: "Confirmer des règlements",
  campaigns: "Valider des questionnaires",
  serving: "Traiter des candidatures",
};

/** Ce qui attend la personne, toutes responsabilités confondues, le plus pressé d'abord. */
export function buildTasks({
  teams,
  gap,
  answers,
  queues,
  questionnaires,
  now,
}: {
  readonly teams: readonly TeamStatus[] | null;
  readonly gap: Awaited<ReturnType<typeof loadChurchGap>>;
  readonly answers: Awaited<ReturnType<typeof loadPendingAnswers>>;
  readonly queues: readonly TodoQueue[];
  readonly questionnaires: readonly OpenAssignment[];
  readonly now: Date;
}): HomeTask[] {
  const tasks: HomeTask[] = [];
  const soon = (d: Date | null | undefined) => !!d && d.getTime() - now.getTime() < SOON_MS;

  for (const t of teams ?? []) {
    const first = t.empty[0];
    if (!first) continue;
    const others = t.empty.length - 1;
    const due = deadlineText(first.deadline, now);
    tasks.push({
      key: `plan-${t.id}`,
      title: `Faire le planning · ${t.name}`,
      meta: [`${capitalize(shortDay.format(first.date))}${others > 0 ? ` et ${others} autre${others > 1 ? "s" : ""} date${others > 1 ? "s" : ""}` : ""}`, due].filter(Boolean).join(" · "),
      href: paths.dashboard({ dept: t.id, event: first.eventId }),
      urgent: soon(first.deadline ?? first.date),
      at: (first.deadline ?? first.date).getTime(),
    });
  }
  for (const q of queues) {
    if (q.count === 0) continue;
    if (q.key === "replacements") {
      for (const item of q.items ?? []) {
        tasks.push({ key: `replace-${item.id}`, title: "Remplacer quelqu'un", meta: `${item.meta} · ${item.label}`, href: item.href, urgent: true, at: now.getTime() });
      }
      continue;
    }
    tasks.push({ key: q.key, title: QUEUE_TITLES[q.key] ?? q.label, href: q.href, urgent: false, count: q.count });
  }
  if (answers) {
    tasks.push({
      key: "answers",
      title: answers.count > 1 ? `Dire si je suis là pour ${answers.count} dates` : "Dire si je suis là",
      meta: capitalize(shortDay.format(answers.first.date)) + (answers.count > 1 ? " pour commencer" : ` · ${answers.first.title}`),
      href: paths.disponibilites(),
      urgent: soon(answers.first.dueAt ?? answers.first.date),
      at: (answers.first.dueAt ?? answers.first.date).getTime(),
    });
  }
  if (gap) {
    tasks.push({
      key: "gap",
      title: gap.teams > 1 ? `${gap.teams} équipes n'ont encore personne` : "1 équipe n'a encore personne",
      meta: `${capitalize(shortDay.format(gap.date))} · ${gap.title}`,
      href: paths.events.starView(gap.eventId),
      urgent: soon(gap.date),
      at: gap.date.getTime(),
    });
  }
  for (const q of questionnaires) {
    tasks.push({
      key: `q-${q.id}`,
      title: q.status === "CHANGES_REQUESTED" ? "Corriger un questionnaire" : "Remplir un questionnaire",
      meta: `${q.formTitle} · ${q.campaignTitle}`,
      href: paths.collectes.reponse(q.id),
      urgent: soon(q.dueAt),
      at: q.dueAt?.getTime(),
    });
  }
  return tasks.toSorted((a, b) => Number(b.urgent) - Number(a.urgent) || (a.at ?? Infinity) - (b.at ?? Infinity));
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
