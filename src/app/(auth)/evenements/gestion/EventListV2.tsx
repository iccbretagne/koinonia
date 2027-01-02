"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Copy, ListChecks, Pencil, Plus, Repeat, Settings2, Trash2 } from "lucide-react";
import DateTile from "@/components/DateTile";
import PeriodNav from "@/components/PeriodNav";
import FilterChip from "@/components/ui/FilterChip";
import { Button, Checkbox, EmptyState, Menu, SearchInput } from "@/components/ui";
import { getEventTypeLabel } from "@/lib/event-types";
import { paths } from "@/lib/paths";
import { deadlineText } from "@/lib/ux-v2/due";
import type { EventItem } from "./EventsClient";

const TZ = "Europe/Paris";
const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

function shift(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

function currentMonth(): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: TZ }).format(new Date()).slice(0, 7);
}

/**
 * Événements du mois, interface 2.0 (spec 106) : une ligne par date, qui ouvre ses réglages ; tous
 * les autres gestes sous « ⋯ », et les cases à cocher seulement quand on veut en changer plusieurs.
 */
export default function EventListV2({
  events,
  month,
  onMonthChange,
  query,
  onQueryChange,
  selectedIds,
  onToggle,
  onClearSelection,
  onCreate,
  onEdit,
  onCopyPlanning,
  onDelete,
}: {
  readonly events: readonly EventItem[];
  readonly month: string;
  readonly onMonthChange: (month: string) => void;
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly selectedIds: ReadonlySet<string>;
  readonly onToggle: (id: string) => void;
  readonly onClearSelection: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (event: EventItem) => void;
  readonly onCopyPlanning: (event: EventItem) => void;
  readonly onDelete: (event: EventItem) => void;
}) {
  const [selecting, setSelecting] = useState(false);
  const [type, setType] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const base = month || currentMonth();
  const types = [...new Set(events.map((e) => e.type))];
  const activeType = type && types.includes(type) ? type : null;
  const shown = activeType ? events.filter((e) => e.type === activeType) : events;

  function row(ev: EventItem) {
    const date = new Date(ev.date);
    const seriesId = ev.isRecurrenceParent ? ev.id : ev.seriesId;
    const teams = ev.eventDepts.length;
    const due = date > now && ev.planningDeadline ? `planning ${deadlineText(new Date(ev.planningDeadline), now)}` : "";
    const meta = [time.format(date).replace(":", "h"), teams === 0 ? "aucune équipe" : `${teams} équipe${teams > 1 ? "s" : ""}`].join(" · ");
    const body = (
      <>
        <DateTile date={date} timeZone={TZ} />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold leading-[22px] text-ink">
            {ev.title}
            {seriesId && <Repeat aria-label="Dans une série" className="ml-1.5 inline size-4 align-[-2px] text-ink-subtle" strokeWidth={1.75} />}
          </span>
          <span className="block text-[13px] leading-[18px] text-ink-muted">{meta}</span>
          {due && <span className="block text-[13px] leading-[18px] text-ink-muted">{due.charAt(0).toUpperCase() + due.slice(1)}</span>}
        </span>
      </>
    );
    const rowClasses = "flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pl-4";
    return (
      <li key={ev.id} className={`flex items-center border-t border-line first:border-t-0 ${selectedIds.has(ev.id) ? "bg-brand-soft" : ""}`}>
        {selecting ? (
          <label className={`${rowClasses} cursor-pointer pr-4`}>
            <Checkbox checked={selectedIds.has(ev.id)} onChange={() => onToggle(ev.id)} aria-label={`Sélectionner ${ev.title}`} />
            {body}
          </label>
        ) : (
          <>
            <Link
              href={paths.admin.event(ev.id)}
              className={`${rowClasses} hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus`}
            >
              {body}
            </Link>
            <Menu
              label={`Actions pour ${ev.title}`}
              className="mr-1"
              items={[
                { label: "Voir qui sert", href: paths.events.starView(ev.id), icon: CalendarDays },
                { label: "Changer le titre, la date ou le type", onSelect: () => onEdit(ev), icon: Pencil },
                { label: "Choisir les équipes et les réglages", href: paths.admin.event(ev.id), icon: Settings2 },
                ...(seriesId ? [{ label: "Régler toute la série", href: paths.admin.event(seriesId, { serie: "1" }), icon: Repeat }] : []),
                { label: "Recopier ce planning sur une autre date", onSelect: () => onCopyPlanning(ev), icon: Copy },
                { label: "Supprimer", onSelect: () => onDelete(ev), icon: Trash2, tone: "danger" as const },
              ]}
            />
          </>
        )}
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button onClick={onCreate}>
          <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
          Créer un événement
        </Button>
        <SearchInput
          aria-label="Rechercher un événement ou une équipe"
          placeholder="Un événement, une équipe…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          className="sm:w-72"
        />
      </div>
      <PeriodNav
        label={monthName.format(new Date(`${base}-01T00:00:00Z`))}
        prev={{ onClick: () => onMonthChange(shift(base, -1)) }}
        next={{ onClick: () => onMonthChange(shift(base, 1)) }}
        prevLabel="Mois précédent"
        nextLabel="Mois suivant"
      />
      <div className="flex flex-wrap items-center gap-2">
        {types.length > 1 &&
          types.map((t) => (
            <FilterChip key={t} pressed={activeType === t} onClick={() => setType(activeType === t ? null : t)}>
              {getEventTypeLabel(t)}
            </FilterChip>
          ))}
        {shown.length > 1 && (
          <Button
            variant="ghost"
            className="ml-auto"
            aria-pressed={selecting}
            onClick={() => {
              if (selecting) onClearSelection();
              setSelecting((v) => !v);
            }}
          >
            <ListChecks aria-hidden="true" className="size-4" strokeWidth={1.75} />
            {selecting ? "Terminer" : "En modifier plusieurs"}
          </Button>
        )}
      </div>
      {shown.length === 0 ? (
        <EmptyState size="sm" title="Aucun événement" description={query ? "Changez de mois ou modifiez la recherche." : "Rien de prévu ce mois-ci."} />
      ) : (
        <ul className="overflow-hidden rounded-card border border-line bg-surface">{shown.map(row)}</ul>
      )}
    </div>
  );
}
