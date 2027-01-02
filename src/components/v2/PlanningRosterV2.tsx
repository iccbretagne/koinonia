"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarClock, Check, ChevronDown, ChevronRight, CopyPlus, MessageSquare, Repeat, UserMinus } from "lucide-react";
import Alert from "@/components/ui/Alert";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import { buttonClasses } from "@/components/ui/button-classes";
import StatusChip from "@/components/ui/StatusChip";
import { SERVICE_STATUS, serviceStatusDescriptor } from "@/components/ui/status";
import type { ServiceStatus } from "@/generated/prisma/client";
import { paths } from "@/lib/paths";
import { groupRoster, type RosterGroupKey } from "@/lib/ux-v2/roster";
import { isPlacedStatus, unavailabilityReason, type GridWithdrawal, type MemberPlanning } from "@/components/PlanningGrid";

/** Date de la même équipe déjà remplie, proposée à « Reprendre une autre date ». */
export interface OtherDate {
  readonly eventId: string;
  /** « Culte · dim. 27 déc. » */
  readonly label: string;
  readonly names: string;
}

const GROUP_TITLES: Readonly<Record<RosterGroupKey, string>> = {
  available: "Disponibles",
  ifNeeded: "Si besoin",
  notAsked: "Pas encore interrogés",
  noResponse: "Sans réponse",
  unavailable: "Pas disponibles",
};

const ROLE_ICONS = { EN_SERVICE_DEBRIEF: MessageSquare, REMPLACANT: Repeat } as const;
const ROLES = ["EN_SERVICE_DEBRIEF", "REMPLACANT"] as const satisfies readonly ServiceStatus[];

/**
 * Une personne. Le gros bouton dit le geste (« Placer ») puis l'état (« En service ») : plus
 * d'icône à deviner. Débrief et Remplaçant n'apparaissent qu'une fois la personne placée. La ligne
 * ne change jamais de place sous le doigt.
 */
function Row({
  member,
  withdrawal,
  isReadOnly,
  onStatusChange,
}: {
  readonly member: MemberPlanning;
  readonly withdrawal?: GridWithdrawal;
  readonly isReadOnly: boolean;
  readonly onStatusChange: (memberId: string, status: string | null) => void;
}) {
  const name = `${member.firstName} ${member.lastName}`;
  const placed = isPlacedStatus(member.status);
  const reason = unavailabilityReason(member.availability);
  const busy = member.availability?.busyElsewhere ?? [];
  const descriptor = serviceStatusDescriptor(member.status);
  return (
    <li className="flex flex-col gap-2 border-t border-line px-4 py-3 first:border-t-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-[22px] text-ink">{name}</p>
          {reason && !placed && <p className="text-[13px] leading-[18px] text-ink-muted">{reason}</p>}
          {member.availability?.enteredByThirdParty && (
            <p className="text-[13px] leading-[18px] text-ink-muted">Réponse saisie par un responsable</p>
          )}
        </div>
        {isReadOnly ? (
          <StatusChip tone={descriptor?.tone ?? "neutral"}>{descriptor?.label ?? "Non placé"}</StatusChip>
        ) : (
          <button
            type="button"
            aria-pressed={placed}
            aria-label={placed ? `${name} est placé, appuyer pour retirer` : `Placer ${name}`}
            onClick={() => onStatusChange(member.id, placed ? null : "EN_SERVICE")}
            className={`inline-flex min-h-11 min-w-28 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-control border px-3 font-display text-sm font-semibold
              transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                placed ? "border-transparent bg-success-soft text-success" : "border-control-line bg-surface text-ink hover:bg-surface-sunken"
              }`}
          >
            {placed && <Check aria-hidden="true" className="size-4" strokeWidth={2.5} />}
            {!placed && "Placer"}
            {placed && (member.status === "REMPLACANT" ? "Remplaçant" : "En service")}
          </button>
        )}
      </div>
      {busy.length > 0 && (
        <p className="flex items-start gap-1.5 text-[13px] leading-[18px] text-warning">
          <CalendarClock aria-hidden="true" className="mt-px size-4 shrink-0" strokeWidth={1.75} />
          Déjà en service ce jour-là : {busy.join(", ")}
        </p>
      )}
      {withdrawal && (
        <Link
          href={paths.planning.remplacement(withdrawal.id)}
          className="flex min-h-11 items-center gap-1.5 text-[13px] font-semibold leading-[18px] text-warning focus-visible:outline-2 focus-visible:outline-focus"
        >
          <UserMinus aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
          Ne peut plus venir{withdrawal.message ? ` : « ${withdrawal.message} »` : ""}. Trouver un remplaçant
        </Link>
      )}
      {placed && reason && (
        <Alert tone="warning">
          {reason} : à confirmer avec {member.firstName} avant de valider son service.
        </Alert>
      )}
      {placed && !isReadOnly && (
        <fieldset aria-label={`Rôle de ${name}`} className="flex flex-wrap gap-2">
          {ROLES.map((role) => {
            const Icon = ROLE_ICONS[role];
            const active = member.status === role;
            return (
              <button
                key={role}
                type="button"
                aria-pressed={active}
                onClick={() => onStatusChange(member.id, active ? "EN_SERVICE" : role)}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold leading-[18px]
                  focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                    active ? "border-brand bg-brand-soft text-brand-text" : "border-line text-ink-muted hover:bg-surface-sunken"
                  }`}
              >
                <Icon aria-hidden="true" className="size-4" strokeWidth={1.75} />
                {role === "EN_SERVICE_DEBRIEF" ? "Fait aussi le débrief" : SERVICE_STATUS.REMPLACANT.label}
              </button>
            );
          })}
        </fieldset>
      )}
    </li>
  );
}

export default function PlanningRosterV2({
  members,
  withdrawals,
  isReadOnly,
  onStatusChange,
  saveState,
  onAsk,
  onRemind,
  canRemindToday,
  nextHref,
  otherDates,
  onCopyFrom,
}: {
  readonly members: readonly MemberPlanning[];
  readonly withdrawals: readonly GridWithdrawal[];
  readonly isReadOnly: boolean;
  readonly onStatusChange: (memberId: string, status: string | null) => void;
  readonly saveState: ReactNode;
  /** Interroger l'équipe ; absent sans `planning:edit`. */
  readonly onAsk?: () => void;
  readonly onRemind?: () => void;
  readonly canRemindToday: boolean;
  readonly nextHref?: string;
  readonly otherDates: readonly OtherDate[];
  readonly onCopyFrom: (source: OtherDate) => Promise<void>;
}) {
  const [copyOpen, setCopyOpen] = useState(false);
  const groups = groupRoster(members);
  const placed = members.filter((m) => isPlacedStatus(m.status));
  const serving = placed.filter((m) => m.status !== "REMPLACANT").length;

  function groupAction(key: RosterGroupKey) {
    if (key === "notAsked" && onAsk) {
      return (
        <Button variant="ghost" size="sm" onClick={onAsk}>
          Interroger
        </Button>
      );
    }
    if (key === "noResponse" && onRemind) {
      return (
        <Button variant="ghost" size="sm" onClick={onRemind} disabled={!canRemindToday}>
          {canRemindToday ? "Relancer" : "Relancés aujourd'hui"}
        </Button>
      );
    }
    return null;
  }

  const rows = (list: readonly MemberPlanning[]) => (
    <ul>
      {list.map((m) => (
        <Row key={m.id} member={m} withdrawal={withdrawals.find((w) => w.memberId === m.id)} isReadOnly={isReadOnly} onStatusChange={onStatusChange} />
      ))}
    </ul>
  );

  return (
    <>
      {!isReadOnly && otherDates.length > 0 && (
        <Button variant="secondary" onClick={() => setCopyOpen(true)} className="self-start max-sm:w-full">
          <CopyPlus aria-hidden="true" className="size-4" strokeWidth={1.75} />
          Reprendre l&apos;équipe d&apos;une autre date
        </Button>
      )}

      {groups.map(({ key, members: list }) => {
        const title = `${GROUP_TITLES[key]} (${list.length})`;
        // Un indisponible déjà placé doit rester visible : le groupe s'ouvre alors d'office.
        if (key === "unavailable" && !list.some((m) => isPlacedStatus(m.status))) {
          return (
            <details key={key} className="group overflow-hidden rounded-card border border-line bg-surface">
              <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between px-4 text-[15px] font-semibold text-ink-muted hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
                {title}
                <ChevronDown aria-hidden="true" className="size-5 transition-transform duration-200 group-open:rotate-180" strokeWidth={1.75} />
              </summary>
              <div className="border-t border-line">{rows(list)}</div>
            </details>
          );
        }
        return (
          <section key={key} aria-label={title} className="flex flex-col gap-2">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <h2 className="font-display text-[15px] font-semibold leading-[22px] text-ink">{title}</h2>
              {groupAction(key)}
            </div>
            <div className="overflow-hidden rounded-card border border-line bg-surface">{rows(list)}</div>
          </section>
        );
      })}

      <div
        data-k-bottom-bar
        className="sticky bottom-[calc(73px+env(safe-area-inset-bottom))] z-10 flex items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-float md:bottom-4"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold leading-[22px] text-ink">
            {placed.length === 0 ? "Personne pour l'instant" : `${serving} en service`}
            {placed.length > 0 && <span className="font-normal text-ink-muted"> · {placed.map((m) => m.firstName).join(", ")}</span>}
          </p>
          {saveState}
        </div>
        {nextHref && (
          <Link href={nextHref} className={`${buttonClasses("primary")} shrink-0`}>
            Date suivante
            <ChevronRight aria-hidden="true" className="size-4" strokeWidth={2} />
          </Link>
        )}
      </div>

      <BottomSheet open={copyOpen} onClose={() => setCopyOpen(false)} title="Reprendre l'équipe d'une autre date">
        <p className="pb-3 text-[15px] leading-[22px] text-ink-muted">Les personnes indisponibles ne seront pas reprises.</p>
        <ul className="overflow-hidden rounded-card border border-line">
          {otherDates.map((d) => (
            <li key={d.eventId} className="border-t border-line first:border-t-0">
              <button
                type="button"
                onClick={() => {
                  setCopyOpen(false);
                  void onCopyFrom(d);
                }}
                className="flex min-h-14 w-full cursor-pointer flex-col items-start justify-center px-4 py-2.5 text-left hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
              >
                <span className="text-base font-semibold leading-[22px] text-ink">{d.label}</span>
                <span className="text-[13px] leading-[18px] text-ink-muted">{d.names}</span>
              </button>
            </li>
          ))}
        </ul>
      </BottomSheet>
    </>
  );
}
