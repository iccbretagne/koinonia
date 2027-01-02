import { Suspense } from "react";
import Link from "next/link";
import type { Session } from "next-auth";
import { ChevronDown, ChevronRight, CircleAlert, CircleCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getUserDepartmentScope, hasChurchPermission } from "@/lib/auth";
import { registry } from "@/lib/registry";
import { buildSpaces } from "@/lib/navigation";
import { loadNavigationInputOnce } from "@/lib/navigation-input";
import { getEventTypeLabel } from "@/lib/event-types";
import { paths } from "@/lib/paths";
import { buildWeekEventsQuery } from "@/lib/week";
import { buildResponsibilities, type Responsibility, type ResponsibilityItem, type ResponsibilityKey } from "@/lib/ux-v2/responsibilities";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/button-classes";
import DateTile from "@/components/DateTile";
import StatusChip from "@/components/ui/StatusChip";
import SearchTrigger from "@/components/v2/SearchTrigger";
import { NextServiceCard } from "../planning/MyPlanningView";
import { loadMyPlanning } from "../planning/my-planning-data";
import BookshopHomeCard from "./BookshopHomeCard";
import InstallCard from "./InstallCard";
import { loadHomeLayout } from "./home-layout-data";
import { buildTasks, loadChurchGap, loadPendingAnswers, loadTeams, type HomeTask, type TeamStatus } from "./home-v2-data";
import { loadTodoQueues } from "./TodoBlock";
import type { OpenAssignment } from "@/modules/campaigns";

/**
 * Accueil 2.0 (spec 106) : d'abord la recherche et ce qui attend la personne, puis **un bloc par
 * responsabilité** (son service, ses équipes, les personnes qu'elle accompagne, l'église…). Une
 * personne à plusieurs rôles voit tous ses blocs, sans changer de vue. Mêmes données, mêmes droits
 * et mêmes écrans que l'Accueil actuel.
 */

const TZ = "Europe/Paris";
/** Un événement commencé depuis moins de six heures est encore « à venir ». */
const STARTED_MS = 6 * 3600_000;
const MAX_TASKS = 4;
const MAX_TILES = 4;
const MAX_EVENTS = 3;
/** Blocs repliés d'office : utiles, pas quotidiens. */
const FOLDED: ReadonlySet<ResponsibilityKey> = new Set<ResponsibilityKey>(["shared", "admin", "platform"]);

const dayFormat = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
const timeFormat = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });

const card = "overflow-hidden rounded-card border border-line bg-surface";
const row =
  "flex min-h-15 items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus";
const chevron = <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />;

async function safe<T>(load: Promise<T>, fallback: T): Promise<T> {
  return load.catch(() => fallback);
}

function TaskRow({ task }: { readonly task: HomeTask }) {
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={task.href} className={row}>
        {task.urgent && <CircleAlert aria-label="Pressé" className="size-5 shrink-0 text-warning" strokeWidth={2} />}
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold leading-[22px] text-ink">{task.title}</span>
          {task.meta && <span className="block text-[13px] leading-[18px] text-ink-muted">{task.meta}</span>}
        </span>
        {task.count !== undefined && <Badge count={task.count} />}
        {chevron}
      </Link>
    </li>
  );
}

function Tasks({ tasks }: { readonly tasks: readonly HomeTask[] }) {
  if (tasks.length === 0) {
    return (
      <p className="flex items-center gap-2 text-[15px] leading-[22px] text-ink-muted">
        <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-success" strokeWidth={1.75} />
        Rien ne vous attend pour le moment.
      </p>
    );
  }
  const rest = tasks.slice(MAX_TASKS);
  return (
    <section aria-labelledby="home-tasks" className="flex flex-col gap-2.5">
      <h2 id="home-tasks" className="font-display text-[17px] font-semibold leading-6 text-ink">
        À faire
      </h2>
      <div className={card}>
        <ul>
          {tasks.slice(0, MAX_TASKS).map((t) => (
            <TaskRow key={t.key} task={t} />
          ))}
        </ul>
        {rest.length > 0 && (
          <details className="group border-t border-line">
            <Summary label={rest.length > 1 ? `${rest.length} autres choses à faire` : "1 autre chose à faire"} />
            <ul className="border-t border-line">
              {rest.map((t) => (
                <TaskRow key={t.key} task={t} />
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}

function Summary({ label }: { readonly label: string }) {
  return (
    <summary
      className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-[15px] font-semibold text-brand-text
        hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden"
    >
      {label}
      <ChevronDown aria-hidden="true" className="size-4 shrink-0 transition-transform duration-200 group-open:rotate-180" strokeWidth={2} />
    </summary>
  );
}

/** Écrans d'un bloc, en lignes : le libellé dit le geste, la phrase dit ce qu'on y trouve. */
function ItemRows({ items }: { readonly items: readonly ResponsibilityItem[] }) {
  return (
    <ul>
      {items.map((i) => {
        const content = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold leading-[22px] text-ink">{i.label}</span>
              {i.description && <span className="block text-[13px] leading-[18px] text-ink-muted">{i.description}</span>}
            </span>
            {i.badge !== undefined && <Badge count={i.badge} />}
            {chevron}
          </>
        );
        return (
          <li key={i.href} className="border-t border-line first:border-t-0">
            {i.external ? (
              <a href={i.href} target="_blank" rel="noopener noreferrer" className={row}>
                {content}
                <span className="sr-only">(nouvel onglet)</span>
              </a>
            ) : (
              <Link href={i.href} className={row}>
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Items({ items }: { readonly items: readonly ResponsibilityItem[] }) {
  const limit = items.length === MAX_TILES + 1 ? items.length : MAX_TILES;
  const rest = items.slice(limit);
  return (
    <div>
      <ItemRows items={items.slice(0, limit)} />
      {rest.length > 0 && (
        <details className="group border-t border-line">
          <Summary label={`Voir les ${rest.length} autres`} />
          <div className="border-t border-line">
            <ItemRows items={rest} />
          </div>
        </details>
      )}
    </div>
  );
}

/** Une équipe : sa prochaine date, qui est placé, et combien de dates restent vides. */
function TeamRow({ team, canEdit }: { readonly team: TeamStatus; readonly canEdit: boolean }) {
  const next = team.next;
  const isEmpty = next?.placed === 0;
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={paths.dashboard({ dept: team.id, ...(next ? { event: next.eventId } : {}) })} className={row}>
        {next && <DateTile date={next.date} timeZone={TZ} />}
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold leading-[22px] text-ink">{team.name}</span>
          <span className="block text-[13px] leading-[18px] text-ink-muted">{next ? next.title : "Aucune date à venir"}</span>
        </span>
        {next && (
          <StatusChip tone={isEmpty ? "warning" : "success"} className="shrink-0">
            {isEmpty ? (canEdit ? "À faire" : "Personne") : `${next.placed} en service`}
          </StatusChip>
        )}
        {chevron}
      </Link>
    </li>
  );
}

function Block({ group, children, items }: { readonly group: Responsibility; readonly children?: React.ReactNode; readonly items: readonly ResponsibilityItem[] }) {
  const Icon = group.icon;
  const id = `home-${group.key}`;
  if (FOLDED.has(group.key)) {
    return (
      <details className={`group ${card}`}>
        <summary
          className="flex min-h-15 cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-surface-sunken focus-visible:outline-2
            focus-visible:-outline-offset-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden"
        >
          <Icon aria-hidden="true" className="size-5 shrink-0 text-brand-text" strokeWidth={1.75} />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[15px] font-semibold leading-[22px] text-ink">{group.title}</span>
            <span className="block truncate text-[13px] leading-[18px] text-ink-muted group-open:hidden">{items.map((i) => i.label).join(", ")}</span>
          </span>
          <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-ink-subtle transition-transform duration-200 group-open:rotate-180" strokeWidth={1.75} />
        </summary>
        <div className="border-t border-line">
          <ItemRows items={items} />
        </div>
      </details>
    );
  }
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5">
      <h2 id={id} className="flex items-center gap-2 font-display text-[17px] font-semibold leading-6 text-ink">
        <Icon aria-hidden="true" className="size-5 shrink-0 text-brand-text" strokeWidth={1.75} />
        {group.title}
      </h2>
      {children}
      {items.length > 0 && (
        <div className={card}>
          <Items items={items} />
        </div>
      )}
    </section>
  );
}

async function loadEvents(session: Session, churchId: string, now: Date) {
  if (!registry.has("planning")) return [];
  const select = { id: true, title: true, type: true, date: true } as const;
  if (await hasChurchPermission(session, "events:view", churchId)) {
    return prisma.event.findMany({ where: { churchId, date: { gte: now } }, orderBy: { date: "asc" }, take: MAX_EVENTS, select });
  }
  if (!(await hasChurchPermission(session, "planning:view", churchId))) return [];
  return (await prisma.event.findMany(buildWeekEventsQuery(churchId, now))).filter((e) => e.date >= now).slice(0, MAX_EVENTS);
}

export default async function HomeV2({
  session,
  churchId,
  name,
  churchName,
  questionnaires,
  openRequests,
}: {
  readonly session: Session;
  readonly churchId: string;
  readonly name: string | null;
  readonly churchName: string | null;
  readonly questionnaires: readonly OpenAssignment[];
  /** Demandes de la personne encore ouvertes. */
  readonly openRequests: number;
}) {
  const now = new Date();
  // Un service ou un culte commencé ce matin reste affiché.
  const since = new Date(now.getTime() - STARTED_MS);
  const canPlanning = registry.has("planning") && (await hasChurchPermission(session, "planning:view", churchId));
  const [{ nav }, myPlanning, teams, gap, answers, queues, events, layout, canEdit] = await Promise.all([
    loadNavigationInputOnce(session, churchId, (session.user.pastoralChurchIds ?? []).includes(churchId)),
    canPlanning ? safe(loadMyPlanning(session.user.id, churchId), null) : null,
    safe(loadTeams(session, churchId, now), null),
    safe(loadChurchGap(session, churchId, now), null),
    safe(loadPendingAnswers(session, churchId, now), null),
    safe(loadTodoQueues(session, churchId), []),
    safe(loadEvents(session, churchId, since), []),
    loadHomeLayout(session, churchId),
    hasChurchPermission(session, "planning:edit", churchId),
  ]);

  const spaces = buildSpaces({ ...nav, homeHref: paths.accueil(), isPastoral: false });
  const groups = buildResponsibilities(spaces, { hasAbsences: nav.hasAbsences === true });
  const byKey = new Map(groups.map((g) => [g.key, g]));
  const shown = layout.order.filter((k) => byKey.has(k) && !layout.hidden.includes(k)).map((k) => byKey.get(k)!);

  const tasks = buildTasks({ teams: canEdit ? teams : null, gap, answers, queues, questionnaires, now });
  const nextService = (myPlanning?.plannings ?? [])
    .filter((p) => new Date(p.eventDepartment.event.date) >= since)
    .toSorted((a, b) => new Date(a.eventDepartment.event.date).getTime() - new Date(b.eventDepartment.event.date).getTime())[0];
  const scope = getUserDepartmentScope(session, churchId);

  function lead(key: ResponsibilityKey): React.ReactNode {
    if (key === "service" && myPlanning) {
      if (!nextService) return <p className="text-[15px] leading-[22px] text-ink-muted">Aucun service prévu pour l&apos;instant.</p>;
      const { event, department } = nextService.eventDepartment;
      return (
        <NextServiceCard
          planning={nextService}
          tasks={myPlanning.tasksByEvent[`${event.id}_${department.id}`] ?? []}
          contacts={myPlanning.contactsByDepartment[department.id] ?? []}
        />
      );
    }
    if (key === "departments" && teams && teams.length > 0) {
      return (
        <ul className={card}>
          {teams.map((t) => (
            <TeamRow key={t.id} team={t} canEdit={canEdit} />
          ))}
        </ul>
      );
    }
    if (key === "events" && events.length > 0) {
      return (
        <ul className={card}>
          {events.map((e) => (
            <li key={e.id} className="border-t border-line first:border-t-0">
              <Link href={paths.events.starView(e.id)} className={row}>
                <DateTile date={e.date} timeZone={TZ} />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold leading-[22px] text-ink">{e.title}</span>
                  <span className="block text-[13px] leading-[18px] text-ink-muted">
                    {timeFormat.format(e.date).replace(":", "h")} · {getEventTypeLabel(e.type)}
                  </span>
                </span>
                {chevron}
              </Link>
            </li>
          ))}
        </ul>
      );
    }
    return null;
  }

  /** Les équipes déjà montrées avec leur état n'ont pas besoin d'une seconde ligne. */
  function itemsOf(g: Responsibility): readonly ResponsibilityItem[] {
    const listed = new Set(scope.scoped ? (teams ?? []).map((t) => t.id) : []);
    return g.items
      .filter((i) => !i.deptId || !listed.has(i.deptId))
      .map((i) => (openRequests > 0 && i.href === paths.requests() ? { ...i, description: `${openRequests} en cours de traitement` } : i));
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div>
          <h1 className="font-display text-[22px] font-bold leading-7 tracking-[-0.015em] text-ink md:text-[28px] md:leading-[34px]">
            {name ? `Bonjour ${name}` : "Bonjour"}
          </h1>
          <p className="text-[15px] leading-[22px] text-ink-muted first-letter:uppercase">
            {dayFormat.format(now)}
            {churchName ? ` · ${churchName}` : ""}
          </p>
        </div>
        <SearchTrigger />
      </header>

      <Tasks tasks={tasks} />

      <Suspense fallback={null}>
        <BookshopHomeCard session={session} churchId={churchId} />
      </Suspense>

      <div className="gap-6 max-lg:flex max-lg:flex-col lg:columns-2 lg:[&>*]:mb-6 lg:[&>*]:break-inside-avoid">
        {shown.map((g) => (
          <Block key={g.key} group={g} items={itemsOf(g)}>
            {lead(g.key)}
          </Block>
        ))}
      </div>

      <div className="flex justify-center">
        <Link href={paths.accueil.ajuster()} className={buttonClasses("ghost")}>
          Ajuster mon accueil
        </Link>
      </div>
      <InstallCard />
    </div>
  );
}
