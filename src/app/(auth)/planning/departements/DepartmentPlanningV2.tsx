import type { ReactNode } from "react";
import type { Session } from "next-auth";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getUserDepartmentScope } from "@/lib/auth";
import { paths } from "@/lib/paths";
import { deadlineText } from "@/lib/ux-v2/due";
import { PLANNED_STATUSES } from "@/modules/planning";
import PageHeader from "@/components/ui/PageHeader";
import PeriodNav from "@/components/PeriodNav";
import PlanningGrid from "@/components/PlanningGrid";
import PlanningDates, { type PlanningDate } from "@/components/v2/PlanningDates";
import PlanningViewsV2 from "@/components/v2/PlanningViewsV2";
import MySwitcher from "../MySwitcher";

const TZ = "Europe/Paris";
const PAST_DATES = 8;
const COPY_CHOICES = 6;
const longDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
const shortDay = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });

/**
 * Planning d'une équipe, interface 2.0 (spec 106). Sans événement : la liste de ses dates et qui y
 * est placé. Avec un événement : la saisie de cette date, et « Date suivante » pour enchaîner.
 * Les autres vues (`children`) sont celles de l'écran actuel.
 */
export default async function DepartmentPlanningV2({
  session,
  churchId,
  deptId,
  eventId,
  view,
  canEdit,
  children,
}: {
  readonly session: Session;
  readonly churchId: string;
  readonly deptId: string;
  readonly eventId?: string;
  readonly view: string;
  readonly canEdit: boolean;
  readonly children?: ReactNode;
}) {
  const scope = getUserDepartmentScope(session, churchId);
  const department = await prisma.department.findFirst({ where: { id: deptId, ministry: { churchId } }, select: { id: true, name: true } });
  if (!department || (scope.scoped && !scope.departmentIds.includes(deptId))) notFound();

  const switcher = <MySwitcher session={session} churchId={churchId} currentId={deptId} />;
  if (view !== "event") {
    return (
      <div className="flex flex-col gap-5">
        {switcher}
        <PageHeader eyebrow="Planning de l'équipe" title={department.name}>
          <PlanningViewsV2 deptId={deptId} view={view} />
        </PageHeader>
        {children}
      </div>
    );
  }

  const now = new Date();
  const today = new Date(now.getTime() - 12 * 3600_000);
  const rows = await prisma.eventDepartment.findMany({
    where: { departmentId: deptId, event: { churchId } },
    select: {
      event: { select: { id: true, title: true, type: true, date: true, planningDeadline: true } },
      plannings: {
        where: { status: { in: [...PLANNED_STATUSES] } },
        select: { member: { select: { firstName: true } } },
        orderBy: { member: { firstName: "asc" } },
      },
    },
    orderBy: { event: { date: "asc" } },
  });
  const dates: PlanningDate[] = rows.map(({ event, plannings }) => ({
    id: event.id,
    title: event.title,
    type: event.type,
    date: event.date.toISOString(),
    due: deadlineText(event.planningDeadline, now),
    names: plannings.map((p) => p.member.firstName),
  }));

  if (!eventId) {
    const isPast = (d: PlanningDate) => new Date(d.date) < today;
    return (
      <div className="flex flex-col gap-5">
        {switcher}
        <PageHeader eyebrow="Planning de l'équipe" title={department.name}>
          <PlanningViewsV2 deptId={deptId} view="event" />
        </PageHeader>
        <PlanningDates deptId={deptId} canEdit={canEdit} upcoming={dates.filter((d) => !isPast(d))} past={dates.filter(isPast).slice(-PAST_DATES).toReversed()} />
      </div>
    );
  }

  const index = dates.findIndex((d) => d.id === eventId);
  const current =
    dates[index] ??
    (await prisma.event
      .findFirst({ where: { id: eventId, churchId }, select: { id: true, title: true, type: true, date: true } })
      .then((e) => e && { ...e, date: e.date.toISOString(), due: "", names: [] }));
  if (!current) notFound();
  const href = (d?: PlanningDate) => (d ? paths.dashboard({ dept: deptId, event: d.id }) : undefined);
  const prev = index > 0 ? href(dates[index - 1]) : undefined;
  const next = index >= 0 ? href(dates[index + 1]) : undefined;
  const at = new Date(current.date);
  // Même type d'abord (un culte ressemble à un culte), puis les dates les plus proches.
  const otherDates = dates
    .filter((d) => d.id !== eventId && d.names.length > 0)
    .toSorted(
      (a, b) =>
        Number(b.type === current.type) - Number(a.type === current.type) ||
        Math.abs(new Date(a.date).getTime() - at.getTime()) - Math.abs(new Date(b.date).getTime() - at.getTime())
    )
    .slice(0, COPY_CHOICES)
    .map((d) => ({ eventId: d.id, label: `${d.title} · ${shortDay.format(new Date(d.date))}`, names: d.names.join(", ") }));

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href={paths.dashboard({ dept: deptId })}
        className="inline-flex min-h-11 items-center gap-2 self-start text-[15px] font-semibold text-brand-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={2} />
        Toutes les dates · {department.name}
      </Link>
      <PeriodNav
        prev={{ href: prev ?? "#", disabled: !prev }}
        next={{ href: next ?? "#", disabled: !next }}
        prevLabel="Date précédente"
        nextLabel="Date suivante"
      >
        <div className="text-center">
          <h1 className="font-display text-[19px] font-bold leading-6 text-balance text-ink">{current.title}</h1>
          <p className="text-[15px] leading-[22px] text-ink-muted first-letter:uppercase">
            {longDay.format(at)} à {time.format(at).replace(":", "h")}
          </p>
        </div>
      </PeriodNav>
      <PlanningGrid key={eventId} eventId={eventId} departmentId={deptId} readOnly={!canEdit} nextHref={next} otherDates={otherDates} />
    </div>
  );
}
