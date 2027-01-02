"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import DateTile from "@/components/DateTile";
import FilterChip from "@/components/ui/FilterChip";
import StatusChip from "@/components/ui/StatusChip";
import { getEventTypeLabel } from "@/lib/event-types";
import { paths } from "@/lib/paths";

export interface PlanningDate {
  readonly id: string;
  readonly title: string;
  readonly type: string;
  readonly date: string;
  /** « avant sam. 16 janv. à 12h », ou « date limite passée » ; vide une fois l'équipe placée. */
  readonly due: string;
  /** Prénoms des personnes placées. */
  readonly names: readonly string[];
}

const TZ = "Europe/Paris";
const month = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: TZ });
const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const MAX_NAMES = 4;

function namesText(names: readonly string[]): string {
  return names.length <= MAX_NAMES + 1 ? names.join(", ") : `${names.slice(0, MAX_NAMES).join(", ")} et ${names.length - MAX_NAMES} autres`;
}

function DateRow({ d, deptId, canEdit }: { readonly d: PlanningDate; readonly deptId: string; readonly canEdit: boolean }) {
  const date = new Date(d.date);
  const isEmpty = d.names.length === 0;
  const meta = [time.format(date).replace(":", "h"), isEmpty && canEdit ? d.due : ""].filter(Boolean).join(" · ");
  return (
    <li className="border-t border-line first:border-t-0">
      <Link
        href={paths.dashboard({ dept: deptId, event: d.id })}
        className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
      >
        <DateTile date={date} timeZone={TZ} />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold leading-[22px] text-ink">{d.title}</span>
          <span className="block text-[13px] leading-[18px] text-ink-muted">{meta}</span>
          {!isEmpty && <span className="block text-[13px] leading-[18px] text-ink">{namesText(d.names)}</span>}
        </span>
        <StatusChip tone={isEmpty ? "warning" : "success"} className="shrink-0">
          {isEmpty ? (canEdit ? "À faire" : "Personne") : `${d.names.length} placé${d.names.length > 1 ? "s" : ""}`}
        </StatusChip>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />
      </Link>
    </li>
  );
}

const box = "overflow-hidden rounded-card border border-line bg-surface";

/** Toutes les dates d'une équipe, avec qui est placé : on voit d'un coup d'œil ce qu'il reste à faire. */
export default function PlanningDates({
  deptId,
  upcoming,
  past,
  canEdit,
}: {
  readonly deptId: string;
  readonly upcoming: readonly PlanningDate[];
  readonly past: readonly PlanningDate[];
  readonly canEdit: boolean;
}) {
  const [type, setType] = useState<string | null>(null);
  const [onlyTodo, setOnlyTodo] = useState(false);
  const types = [...new Set(upcoming.map((d) => d.type))];
  const todo = upcoming.filter((d) => d.names.length === 0).length;
  const shown = upcoming.filter((d) => (!type || d.type === type) && (!onlyTodo || d.names.length === 0));
  const byMonth = new Map<string, PlanningDate[]>();
  for (const d of shown) {
    const label = month.format(new Date(d.date));
    byMonth.set(label, [...(byMonth.get(label) ?? []), d]);
  }

  return (
    <div className="flex flex-col gap-5">
      {(types.length > 1 || (todo > 0 && todo < upcoming.length)) && (
        <div role="group" aria-label="Filtrer les dates" className="flex flex-wrap gap-2">
          {canEdit && todo > 0 && todo < upcoming.length && (
            <FilterChip pressed={onlyTodo} onClick={() => setOnlyTodo((v) => !v)}>
              À faire ({todo})
            </FilterChip>
          )}
          {types.length > 1 &&
            types.map((t) => (
              <FilterChip key={t} pressed={type === t} onClick={() => setType((prev) => (prev === t ? null : t))}>
                {getEventTypeLabel(t)}
              </FilterChip>
            ))}
        </div>
      )}
      {shown.length === 0 && <p className="text-[15px] leading-[22px] text-ink-muted">Aucune date à venir pour cette équipe.</p>}
      {[...byMonth].map(([label, dates]) => (
        <section key={label} aria-label={label} className="flex flex-col gap-2">
          <h2 className="font-display text-[15px] font-semibold leading-[22px] text-ink first-letter:uppercase">{label}</h2>
          <ul className={box}>
            {dates.map((d) => (
              <DateRow key={d.id} d={d} deptId={deptId} canEdit={canEdit} />
            ))}
          </ul>
        </section>
      ))}
      {past.length > 0 && (
        <details className={`group ${box}`}>
          <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between px-4 text-[15px] font-semibold text-ink-muted hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
            Dates passées
            <ChevronDown aria-hidden="true" className="size-5 transition-transform duration-200 group-open:rotate-180" strokeWidth={1.75} />
          </summary>
          <ul className="border-t border-line">
            {past.map((d) => (
              <DateRow key={d.id} d={d} deptId={deptId} canEdit={false} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
